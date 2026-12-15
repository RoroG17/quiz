import { defineStore } from 'pinia'
import { C2S, S2C } from '@quiz/shared'
import { clockOffset, createSocket, request } from '@/api/socket.js'

const KEY = 'quiz.player'

function saved() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}

/** État d'un joueur sur son téléphone. */
export const usePlayerStore = defineStore('player', {
  state: () => ({
    pin: null,
    playerId: null,
    nickname: '',
    title: '',
    questionCount: 0,
    playerCount: 0,
    phase: 'idle',
    connected: false,
    question: null,
    picked: null,
    canAnswer: true,
    result: null,
    rank: null,
    final: null,
    score: 0,
    offset: 0,
    error: null
  }),

  actions: {
    ensureSocket() {
      if (this._socket) return this._socket
      const socket = createSocket()
      this._socket = socket
      socket.on('connect', () => {
        this.connected = true
        // Reconnexion après une coupure : on reprend sa place.
        if (this.playerId) this.rejoin().catch(() => {})
      })
      socket.on('disconnect', () => (this.connected = false))
      socket.on(S2C.LOBBY_UPDATE, l => (this.playerCount = l.count))
      socket.on(S2C.QUESTION_SHOW, q => {
        this.question = q
        this.offset = clockOffset(q.serverNow)
        this.picked = null
        this.result = null
        this.canAnswer = true
        this.phase = 'question'
      })
      socket.on(S2C.PLAYER_RESULT, r => {
        this.result = r
        this.score = r.totalScore
        this.rank = { rank: r.rank, totalPlayers: r.totalPlayers, gapToNext: r.gapToNext, nextNickname: r.nextNickname }
        this.phase = 'result'
      })
      socket.on(S2C.QUESTION_REVEAL, r => {
        // Joueur arrivé en cours de question : pas de résultat personnel.
        if (this.phase === 'waiting-next' || this.phase === 'lobby') this.question = r
      })
      socket.on(S2C.PLAYER_RANK, r => {
        this.rank = r
        this.score = r.totalScore
        this.phase = 'rank'
      })
      socket.on(S2C.PLAYER_FINAL, f => {
        this.final = f
        this.phase = 'final'
        this.forget()
      })
      socket.on(S2C.PLAYER_KICKED, () => {
        this.phase = 'kicked'
        this.forget()
      })
      socket.on(S2C.SESSION_CANCELLED, () => {
        this.phase = 'cancelled'
        this.forget()
      })
      socket.connect()
      return socket
    },

    applySnapshot(s) {
      this.title = s.title
      this.questionCount = s.questionCount
      this.playerCount = s.playerCount
      this.offset = clockOffset(s.serverNow)
      const me = s.me ?? {}
      this.nickname = me.nickname ?? this.nickname
      this.score = me.score ?? 0
      this.canAnswer = me.canAnswer ?? true
      if (me.rank) this.rank = { rank: me.rank, totalPlayers: me.totalPlayers, gapToNext: me.gapToNext, nextNickname: me.nextNickname }
      switch (s.status) {
        case 'LOBBY':
          this.phase = 'lobby'
          break
        case 'QUESTION':
          this.question = s.question
          this.picked = me.answer ?? null
          this.phase = !this.canAnswer ? 'waiting-next' : this.picked ? 'sent' : 'question'
          break
        case 'REVEAL':
        case 'LEADERBOARD':
          this.question = s.question
          this.result = me.result
            ? { ...me.result, totalScore: me.score, correctIndexes: s.question.correctIndexes, answered: me.result.picked.length > 0 }
            : null
          this.phase = this.result ? 'result' : 'waiting-next'
          break
        default:
          this.phase = 'cancelled'
      }
    },

    async join(pin, nickname) {
      const socket = this.ensureSocket()
      const res = await request(socket, C2S.PLAYER_JOIN, { pin, nickname })
      this.pin = pin.replace(/\s/g, '')
      this.playerId = res.playerId
      sessionStorage.setItem(KEY, JSON.stringify({ pin: this.pin, token: res.reconnectToken, playerId: res.playerId }))
      this.applySnapshot(res.state)
    },

    /** Reprend la partie après un rechargement (jeton en sessionStorage). */
    async rejoin() {
      const s = saved()
      if (!s) throw { code: 'SESSION_NOT_FOUND' }
      const socket = this.ensureSocket()
      try {
        const res = await request(socket, C2S.PLAYER_REJOIN, { pin: s.pin, reconnectToken: s.token })
        this.pin = s.pin
        this.playerId = res.playerId
        this.applySnapshot(res.state)
      } catch (err) {
        if (err.code !== 'TIMEOUT') this.forget()
        throw err
      }
    },

    hasSavedSession(pin) {
      const s = saved()
      return Boolean(s && (!pin || s.pin === pin))
    },

    async answer(choiceIndexes) {
      const res = await request(this._socket, C2S.PLAYER_ANSWER, {
        questionId: this.question.questionId,
        choiceIndexes
      })
      this.picked = res.picked
      this.phase = 'sent'
    },

    forget() {
      sessionStorage.removeItem(KEY)
    },

    leave() {
      this.forget()
      this._socket?.removeAllListeners()
      this._socket?.disconnect()
      this._socket = null
      this.$reset()
    }
  }
})
