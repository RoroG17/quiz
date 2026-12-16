import {
  ERROR_CODES,
  LIMITS,
  S2C,
  SESSION_STATUS as S,
  computePoints,
  isAnswerCorrect,
  normalizeAnswer,
  rankPlayers
} from '@quiz/shared'

/** Temps laissé à un joueur pour se reconnecter avant de ne plus être attendu. */
export const RECONNECT_GRACE_MS = 5000

export class GameError extends Error {
  constructor(code, message) {
    super(message ?? code)
    this.code = code
  }
}

/**
 * Une partie en cours : machine à états (spec technique, section 7).
 * Le serveur est seul maître du temps, des réponses et des points.
 *
 * Dépendances injectées pour pouvoir tester la logique sans réseau :
 * - store : écritures en base (async)
 * - out   : { room(event, data), host(event, data), player(playerId, event, data) }
 * - clock : () => Date.now()
 */
export class Game {
  constructor({
    session,
    quiz,
    players = [],
    store,
    out,
    clock = () => Date.now(),
    multiIntroMs = LIMITS.MULTI_INTRO_MS,
    onEnd
  }) {
    this.id = session.id
    this.pin = session.pin
    this.hostId = session.hostId
    this.status = session.status
    this.index = session.currentIndex
    this.locked = session.locked
    this.quiz = quiz
    this.store = store
    this.out = out
    this.clock = clock
    this.multiIntroMs = multiIntroMs
    this.onEnd = onEnd ?? (() => {})
    this.timer = null
    this.questionStartedAt = 0
    this.endsAt = 0
    /** playerId → { picked, isCorrect, points, responseMs } pour la question courante */
    this.round = new Map()
    /** Dernier classement calculé (pour les écarts entre deux classements). */
    this.lastRanks = new Map()
    /** playerId → état du joueur */
    this.players = new Map()
    for (const p of players) this.addPlayer(p)
  }

  // ───────────── Joueurs ─────────────

  addPlayer(p) {
    const player = {
      id: p.id,
      nickname: p.nickname,
      score: p.score ?? 0,
      correctMs: p.correctMs ?? 0,
      correctCount: p.correctCount ?? 0,
      joinedAt: p.joinedAt ?? new Date(),
      kicked: Boolean(p.kickedAt ?? p.kicked),
      connections: 0,
      disconnectedAt: null,
      /** Index de la première question à laquelle il peut répondre. */
      eligibleFrom:
        p.eligibleFrom ??
        ([S.QUESTION, S.REVEAL, S.LEADERBOARD].includes(this.status) ? this.index + 1 : 0)
    }
    this.players.set(player.id, player)
    return player
  }

  get activePlayers() {
    return [...this.players.values()].filter(p => !p.kicked)
  }

  get currentQuestion() {
    return this.quiz.questions[this.index] ?? null
  }

  lobbyPayload() {
    return {
      players: this.activePlayers.map(p => ({ id: p.id, nickname: p.nickname, connected: p.connections > 0 })),
      count: this.activePlayers.length,
      locked: this.locked
    }
  }

  broadcastLobby() {
    this.out.room(S2C.LOBBY_UPDATE, this.lobbyPayload())
  }

  canJoin() {
    if (this.locked) return ERROR_CODES.SESSION_LOCKED
    if (this.activePlayers.length >= LIMITS.PLAYERS_MAX) return ERROR_CODES.SESSION_FULL
    if (this.status === S.FINISHED || this.status === S.CANCELLED) return ERROR_CODES.SESSION_NOT_FOUND
    return null
  }

  connect(playerId) {
    const p = this.players.get(playerId)
    if (!p) return
    p.connections++
    p.disconnectedAt = null
    if (p.connections === 1) this.broadcastLobby()
  }

  disconnect(playerId) {
    const p = this.players.get(playerId)
    if (!p) return
    p.connections = Math.max(0, p.connections - 1)
    if (p.connections === 0) {
      p.disconnectedAt = this.clock()
      this.broadcastLobby()
      // Délai de grâce : un rechargement de page ne doit pas fermer la question.
      const t = setTimeout(() => {
        if (this.status !== S.QUESTION) return
        this.emitProgress()
        this.maybeCloseWhenAllAnswered()
      }, RECONNECT_GRACE_MS + 50)
      t.unref?.()
    }
  }

  async kick(playerId) {
    const p = this.players.get(playerId)
    if (!p || p.kicked) return
    p.kicked = true
    await this.store.kickPlayer(playerId)
    this.out.player(playerId, S2C.PLAYER_KICKED, {})
    this.broadcastLobby()
    this.maybeCloseWhenAllAnswered()
  }

  async setLocked(locked) {
    this.locked = locked
    await this.store.updateSession(this.id, { locked })
    this.broadcastLobby()
  }

  // ───────────── Machine à états ─────────────

  assert(...statuses) {
    if (!statuses.includes(this.status)) throw new GameError(ERROR_CODES.WRONG_STATE)
  }

  async start() {
    this.assert(S.LOBBY)
    await this.store.updateSession(this.id, { startedAt: new Date() })
    await this.openQuestion(0)
  }

  async openQuestion(i) {
    this.status = S.QUESTION
    this.index = i
    this.round.clear()
    const q = this.currentQuestion
    // Question à choix multiples : une pop-up d'avertissement s'affiche d'abord,
    // le minuteur (et donc le calcul des points) ne démarre qu'après.
    this.questionStartedAt = this.clock() + (q.multiple ? this.multiIntroMs : 0)
    this.endsAt = this.questionStartedAt + q.timeLimit * 1000
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.close().catch(err => this.store.logError?.(err))
    }, this.endsAt - this.clock() + LIMITS.ANSWER_GRACE_MS)
    this.timer.unref?.()
    await this.store.updateSession(this.id, { status: S.QUESTION, currentIndex: i })
    this.out.room(S2C.QUESTION_SHOW, this.publicQuestion())
    this.emitProgress()
  }

  /** Question sans les bonnes réponses (jamais envoyées avant la révélation). */
  publicQuestion() {
    const q = this.currentQuestion
    return {
      index: this.index,
      total: this.quiz.questions.length,
      questionId: q.id,
      text: q.text,
      choices: q.choices.map((label, index) => ({ index, label })),
      multiple: q.multiple,
      timeLimit: q.timeLimit,
      startsAt: this.questionStartedAt,
      endsAt: this.endsAt,
      serverNow: this.clock()
    }
  }

  /**
   * Joueurs attendus pour la question courante : non exclus, arrivés avant,
   * connectés (ou déconnectés depuis moins de RECONNECT_GRACE_MS).
   */
  expectedPlayers() {
    const now = this.clock()
    return this.activePlayers.filter(
      p =>
        p.eligibleFrom <= this.index &&
        (p.connections > 0 || (p.disconnectedAt !== null && now - p.disconnectedAt < RECONNECT_GRACE_MS))
    )
  }

  eligiblePlayers() {
    return this.activePlayers.filter(p => p.eligibleFrom <= this.index)
  }

  emitProgress() {
    const expected = this.expectedPlayers()
    this.out.host(S2C.QUESTION_PROGRESS, {
      answered: expected.filter(p => this.round.has(p.id)).length,
      expected: expected.length
    })
  }

  async answer(playerId, questionId, choiceIndexes) {
    this.assert(S.QUESTION)
    const p = this.players.get(playerId)
    const q = this.currentQuestion
    if (!p || p.kicked) throw new GameError(ERROR_CODES.FORBIDDEN)
    if (q.id !== questionId) throw new GameError(ERROR_CODES.WRONG_STATE)
    if (p.eligibleFrom > this.index) throw new GameError(ERROR_CODES.WRONG_STATE, 'Tu joues à partir de la prochaine question.')
    if (this.round.has(playerId)) throw new GameError(ERROR_CODES.ALREADY_ANSWERED)
    const responseMs = this.clock() - this.questionStartedAt
    if (responseMs < 0) throw new GameError(ERROR_CODES.WRONG_STATE, 'La question n’a pas encore commencé.')
    if (responseMs > q.timeLimit * 1000 + LIMITS.ANSWER_GRACE_MS) throw new GameError(ERROR_CODES.TOO_LATE)
    const picked = normalizeAnswer(choiceIndexes, q.choices.length, q.multiple)
    if (!picked) throw new GameError(ERROR_CODES.INVALID_ANSWER)

    const isCorrect = isAnswerCorrect(picked, q.correct)
    const points = computePoints(isCorrect, responseMs, q.timeLimit * 1000, q.points)
    // Enregistré en mémoire AVANT toute attente : une double réponse simultanée est refusée.
    this.round.set(playerId, { picked, isCorrect, points, responseMs })
    p.score += points
    if (isCorrect) {
      p.correctMs += responseMs
      p.correctCount++
    }
    await this.store.insertAnswer({
      sessionId: this.id,
      playerId,
      questionId,
      choiceIndexes: picked,
      isCorrect,
      responseMs,
      points
    })
    this.emitProgress()
    this.maybeCloseWhenAllAnswered()
    return { picked }
  }

  maybeCloseWhenAllAnswered() {
    if (this.status !== S.QUESTION) return
    const expected = this.expectedPlayers()
    if (expected.length > 0 && expected.every(p => this.round.has(p.id))) {
      this.close().catch(err => this.store.logError?.(err))
    }
  }

  /** Ferme la question (idempotent) et révèle la réponse. */
  async close() {
    if (this.status !== S.QUESTION) return
    this.status = S.REVEAL
    clearTimeout(this.timer)
    const q = this.currentQuestion

    const missing = this.eligiblePlayers()
      .filter(p => !this.round.has(p.id))
      .map(p => {
        const row = { picked: [], isCorrect: false, points: 0, responseMs: q.timeLimit * 1000 }
        this.round.set(p.id, row)
        return {
          sessionId: this.id,
          playerId: p.id,
          questionId: q.id,
          choiceIndexes: [],
          isCorrect: false,
          responseMs: row.responseMs,
          points: 0
        }
      })
    await this.store.insertAnswers(missing)
    await this.store.updateSession(this.id, { status: S.REVEAL })

    const distribution = q.choices.map(() => 0)
    let correctCount = 0
    let answeredCount = 0
    for (const r of this.round.values()) {
      if (r.picked.length) answeredCount++
      if (r.isCorrect) correctCount++
      for (const i of r.picked) distribution[i]++
    }
    const ranked = this.ranking()

    this.out.room(S2C.QUESTION_REVEAL, {
      index: this.index,
      total: this.quiz.questions.length,
      questionId: q.id,
      text: q.text,
      choices: q.choices.map((label, index) => ({ index, label })),
      multiple: q.multiple,
      correctIndexes: q.correct,
      distribution,
      correctCount,
      answeredCount,
      playerCount: this.eligiblePlayers().length,
      isLast: this.index === this.quiz.questions.length - 1
    })
    for (const entry of ranked) {
      const r = this.round.get(entry.id)
      this.out.player(entry.id, S2C.PLAYER_RESULT, {
        index: this.index,
        answered: Boolean(r?.picked.length),
        picked: r?.picked ?? [],
        isCorrect: r?.isCorrect ?? false,
        points: r?.points ?? 0,
        correctIndexes: q.correct,
        ...this.rankInfo(entry, ranked)
      })
    }
  }

  ranking() {
    return rankPlayers(this.activePlayers)
  }

  rankInfo(entry, ranked) {
    const pos = ranked.findIndex(p => p.id === entry.id)
    const ahead = pos > 0 ? ranked[pos - 1] : null
    return {
      totalScore: entry.score,
      rank: entry.rank,
      totalPlayers: ranked.length,
      gapToNext: ahead ? ahead.score - entry.score : 0,
      nextNickname: ahead?.nickname ?? null
    }
  }

  async showLeaderboard() {
    this.assert(S.REVEAL)
    this.status = S.LEADERBOARD
    await this.store.updateSession(this.id, { status: S.LEADERBOARD })
    const ranked = this.ranking()
    this.out.room(S2C.LEADERBOARD_SHOW, {
      index: this.index,
      total: this.quiz.questions.length,
      isLast: this.index === this.quiz.questions.length - 1,
      top: ranked.slice(0, LIMITS.LEADERBOARD_TOP).map(p => ({
        id: p.id,
        nickname: p.nickname,
        score: p.score,
        rank: p.rank,
        delta: this.lastRanks.has(p.id) ? this.lastRanks.get(p.id) - p.rank : 0
      })),
      playerCount: ranked.length
    })
    for (const entry of ranked) {
      this.out.player(entry.id, S2C.PLAYER_RANK, this.rankInfo(entry, ranked))
    }
    this.lastRanks = new Map(ranked.map(p => [p.id, p.rank]))
  }

  async next() {
    this.assert(S.REVEAL, S.LEADERBOARD)
    if (this.index + 1 < this.quiz.questions.length) {
      await this.openQuestion(this.index + 1)
    } else {
      await this.finish()
    }
  }

  async finish() {
    clearTimeout(this.timer)
    this.status = S.FINISHED
    await this.store.updateSession(this.id, { status: S.FINISHED, endedAt: new Date() })
    const ranked = this.ranking()
    const total = this.quiz.questions.length
    this.out.room(S2C.SESSION_FINISHED, {
      title: this.quiz.title,
      total,
      leaderboard: ranked.map(p => ({
        id: p.id,
        rank: p.rank,
        nickname: p.nickname,
        score: p.score,
        correctCount: p.correctCount
      })),
      playerCount: ranked.length
    })
    for (const entry of ranked) {
      this.out.player(entry.id, S2C.PLAYER_FINAL, {
        rank: entry.rank,
        score: entry.score,
        correctCount: entry.correctCount,
        totalQuestions: total,
        totalPlayers: ranked.length
      })
    }
    this.onEnd(this)
  }

  async cancel() {
    clearTimeout(this.timer)
    this.status = S.CANCELLED
    await this.store.updateSession(this.id, { status: S.CANCELLED, endedAt: new Date() })
    this.out.room(S2C.SESSION_CANCELLED, {})
    this.onEnd(this)
  }

  // ───────────── Instantanés (connexion, rechargement) ─────────────

  snapshotFor(playerId) {
    const p = playerId ? this.players.get(playerId) : null
    const base = {
      sessionId: this.id,
      pin: this.pin,
      status: this.status,
      title: this.quiz.title,
      questionCount: this.quiz.questions.length,
      index: this.index,
      playerCount: this.activePlayers.length,
      serverNow: this.clock()
    }
    if (p) {
      const ranked = this.ranking()
      const entry = ranked.find(r => r.id === p.id)
      base.me = {
        id: p.id,
        nickname: p.nickname,
        score: p.score,
        ...(entry ? this.rankInfo(entry, ranked) : {}),
        canAnswer: p.eligibleFrom <= this.index
      }
    }
    if (this.status === S.QUESTION) {
      base.question = this.publicQuestion()
      if (p) base.me.answer = this.round.get(p.id)?.picked ?? null
    }
    if (this.status === S.REVEAL || this.status === S.LEADERBOARD) {
      const q = this.currentQuestion
      base.question = {
        index: this.index,
        total: this.quiz.questions.length,
        questionId: q.id,
        text: q.text,
        choices: q.choices.map((label, index) => ({ index, label })),
        multiple: q.multiple,
        correctIndexes: q.correct
      }
      if (p) {
        const r = this.round.get(p.id)
        base.me.result = r ? { picked: r.picked, isCorrect: r.isCorrect, points: r.points } : null
      }
    }
    return base
  }

  hostSnapshot() {
    const snap = this.snapshotFor(null)
    snap.lobby = this.lobbyPayload()
    if (this.status === S.QUESTION) {
      const expected = this.expectedPlayers()
      snap.progress = {
        answered: expected.filter(p => this.round.has(p.id)).length,
        expected: expected.length
      }
    }
    return snap
  }
}
