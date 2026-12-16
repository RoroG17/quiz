import { eq } from 'drizzle-orm'
import { ACTIVE_STATUSES, SESSION_STATUS } from '@quiz/shared'
import { config } from '../config.js'
import { db } from '../db/client.js'
import { sessions } from '../db/schema.js'
import { loadQuizContent } from '../modules/quiz/service.js'
import { Game } from './Game.js'
import { dbStore, findActiveSessionByPin, loadPlayers, loadRound } from './store.js'

/**
 * Parties actives en mémoire (une seule instance serveur au MVP).
 * Une partie absente de la mémoire (redémarrage) est reconstruite depuis la base.
 */
export class GameRegistry {
  constructor({ makeOutput, store = dbStore }) {
    this.games = new Map()
    this.byPin = new Map()
    this.loading = new Map()
    this.makeOutput = makeOutput
    this.store = store
  }

  get(sessionId) {
    return this.games.get(sessionId) ?? null
  }

  async load(sessionId) {
    if (this.games.has(sessionId)) return this.games.get(sessionId)
    if (this.loading.has(sessionId)) return this.loading.get(sessionId)
    const promise = this.#build(sessionId).finally(() => this.loading.delete(sessionId))
    this.loading.set(sessionId, promise)
    return promise
  }

  async loadByPin(pin) {
    const id = this.byPin.get(pin)
    if (id && this.games.has(id)) return this.games.get(id)
    const row = await findActiveSessionByPin(pin)
    return row ? this.load(row.id) : null
  }

  async #build(sessionId) {
    const session = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) })
    if (!session || !ACTIVE_STATUSES.includes(session.status)) return null
    const quiz = await loadQuizContent(session.quizId)
    const playerRows = await loadPlayers(sessionId)
    const game = new Game({
      session,
      quiz,
      players: playerRows.map(p => ({ ...p, eligibleFrom: 0 })),
      store: this.store,
      out: this.makeOutput(sessionId),
      multiIntroMs: config.multiIntroMs,
      onEnd: g => this.remove(g.id)
    })
    this.games.set(sessionId, game)
    this.byPin.set(game.pin, sessionId)
    if (game.currentQuestion) {
      for (const r of await loadRound(sessionId, game.currentQuestion.id)) {
        game.round.set(r.playerId, {
          picked: r.picked,
          isCorrect: r.isCorrect,
          points: r.points,
          responseMs: r.responseMs
        })
      }
    }
    // Redémarrage en pleine question : le minuteur est perdu, on révèle tout de suite.
    if (game.status === SESSION_STATUS.QUESTION) await game.close()
    return game
  }

  remove(sessionId) {
    const game = this.games.get(sessionId)
    if (!game) return
    clearTimeout(game.timer)
    this.games.delete(sessionId)
    this.byPin.delete(game.pin)
  }

  /** Parties chargées, pour les tâches de maintenance. */
  all() {
    return [...this.games.values()]
  }
}
