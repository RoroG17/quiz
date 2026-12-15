import QRCode from 'qrcode'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { ACTIVE_STATUSES, ERROR_CODES } from '@quiz/shared'
import { config } from '../../config.js'
import { db } from '../../db/client.js'
import { questions, quizzes, sessions } from '../../db/schema.js'
import { AppError, forbidden, notFound } from '../../lib/errors.js'
import { randomPin } from '../../lib/crypto.js'
import { getOwnedQuiz } from '../quiz/service.js'

export const joinUrlFor = pin => `${config.publicAppUrl}${config.joinPath}?pin=${pin}`

export async function findActiveSessionForHost(hostId) {
  return db.query.sessions.findFirst({
    where: and(eq(sessions.hostId, hostId), inArray(sessions.status, ACTIVE_STATUSES))
  })
}

/** Crée une session : PIN unique parmi les sessions actives, une seule session active par hôte. */
export async function createSession(hostId, quizId) {
  await getOwnedQuiz(hostId, quizId)
  const [{ n }] = await db
    .select({ n: sql`count(*)::int` })
    .from(questions)
    .where(eq(questions.quizId, quizId))
  if (n === 0) throw new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'Ce quiz ne contient aucune question.')

  const active = await findActiveSessionForHost(hostId)
  if (active) {
    throw new AppError(ERROR_CODES.SESSION_ALREADY_ACTIVE, 409, undefined, [
      { path: 'sessionId', message: active.id }
    ])
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    const pin = randomPin()
    try {
      const [row] = await db.insert(sessions).values({ quizId, hostId, pin }).returning()
      return describeSession(row)
    } catch (err) {
      if (err.code === '23505' && String(err.constraint).includes('pin')) continue
      throw err
    }
  }
  throw new AppError(ERROR_CODES.INTERNAL, 503, 'Impossible de générer un code, réessaie.')
}

export async function describeSession(row) {
  const joinUrl = joinUrlFor(row.pin)
  return {
    sessionId: row.id,
    quizId: row.quizId,
    pin: row.pin,
    status: row.status,
    joinUrl,
    qrCodeDataUrl: await QRCode.toDataURL(joinUrl, { margin: 1, width: 512 })
  }
}

export async function getHostSession(hostId, sessionId) {
  const row = await db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) })
  if (!row) throw notFound(ERROR_CODES.SESSION_NOT_FOUND)
  if (row.hostId !== hostId) throw forbidden()
  return row
}

/** Infos publiques d'un PIN, pour l'écran Rejoindre. */
export async function getPublicSession(pin) {
  const [row] = await db
    .select({
      status: sessions.status,
      locked: sessions.locked,
      title: quizzes.title
    })
    .from(sessions)
    .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
    .where(and(eq(sessions.pin, pin), inArray(sessions.status, ACTIVE_STATUSES)))
    .limit(1)
  if (!row) throw notFound(ERROR_CODES.SESSION_NOT_FOUND)
  return { pin, title: row.title, status: row.status, locked: row.locked }
}

/** Historique des sessions d'un quiz (archivé compris). */
export async function listQuizSessions(hostId, quizId) {
  await getOwnedQuiz(hostId, quizId, { allowArchived: true })
  return db
    .select({
      id: sessions.id,
      pin: sessions.pin,
      status: sessions.status,
      createdAt: sessions.createdAt,
      startedAt: sessions.startedAt,
      endedAt: sessions.endedAt,
      playerCount: sql`(select count(*)::int from players p where p.session_id = "sessions"."id" and p.kicked_at is null)`
    })
    .from(sessions)
    .where(eq(sessions.quizId, quizId))
    .orderBy(desc(sessions.createdAt))
}

/** Toutes les sessions terminées de l'hôte, tous quiz confondus. */
export async function listHostSessions(hostId) {
  return db
    .select({
      id: sessions.id,
      pin: sessions.pin,
      status: sessions.status,
      quizId: sessions.quizId,
      quizTitle: quizzes.title,
      startedAt: sessions.startedAt,
      endedAt: sessions.endedAt,
      playerCount: sql`(select count(*)::int from players p where p.session_id = "sessions"."id" and p.kicked_at is null)`
    })
    .from(sessions)
    .innerJoin(quizzes, eq(quizzes.id, sessions.quizId))
    .where(and(eq(sessions.hostId, hostId), eq(sessions.status, 'FINISHED')))
    .orderBy(desc(sessions.startedAt))
    .limit(200)
}
