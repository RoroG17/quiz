import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db/client.js'
import { answers, players, sessions } from '../db/schema.js'
import { logger } from '../lib/logger.js'

/** Écritures en base utilisées par le moteur de jeu. */
export const dbStore = {
  async updateSession(id, patch) {
    await db
      .update(sessions)
      .set({ ...patch, lastActivityAt: new Date() })
      .where(eq(sessions.id, id))
  },

  async insertAnswer(row) {
    await db.transaction(async tx => {
      await tx.insert(answers).values(row)
      if (row.points) {
        await tx
          .update(players)
          .set({ score: sql`${players.score} + ${row.points}` })
          .where(eq(players.id, row.playerId))
      }
    })
  },

  async insertAnswers(rows) {
    if (!rows.length) return
    await db.insert(answers).values(rows).onConflictDoNothing()
  },

  async kickPlayer(playerId) {
    await db.update(players).set({ kickedAt: new Date() }).where(eq(players.id, playerId))
  },

  logError(err) {
    logger.error({ err }, 'Erreur du moteur de jeu')
  }
}

/** Joueurs d'une session avec leurs cumuls (pour reconstruire une partie). */
export async function loadPlayers(sessionId) {
  return db
    .select({
      id: players.id,
      nickname: players.nickname,
      score: players.score,
      joinedAt: players.joinedAt,
      kickedAt: players.kickedAt,
      correctMs: sql`coalesce((select sum(a.response_ms)::int from answers a where a.player_id = "players"."id" and a.is_correct), 0)`,
      correctCount: sql`coalesce((select count(*)::int from answers a where a.player_id = "players"."id" and a.is_correct), 0)`
    })
    .from(players)
    .where(eq(players.sessionId, sessionId))
}

export async function findActiveSessionByPin(pin) {
  return db.query.sessions.findFirst({
    where: and(
      eq(sessions.pin, pin),
      inArray(sessions.status, ['LOBBY', 'QUESTION', 'REVEAL', 'LEADERBOARD'])
    )
  })
}

/** Réponses déjà enregistrées pour une question (reconstruction après redémarrage). */
export async function loadRound(sessionId, questionId) {
  return db
    .select({
      playerId: answers.playerId,
      picked: answers.choiceIndexes,
      isCorrect: answers.isCorrect,
      points: answers.points,
      responseMs: answers.responseMs
    })
    .from(answers)
    .where(and(eq(answers.sessionId, sessionId), eq(answers.questionId, questionId)))
}
