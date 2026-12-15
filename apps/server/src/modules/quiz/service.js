import { and, asc, count, desc, eq, ilike, inArray, isNull, sql } from 'drizzle-orm'
import { ERROR_CODES } from '@quiz/shared'
import { db } from '../../db/client.js'
import { choices, questions, quizzes, sessions } from '../../db/schema.js'
import { AppError, forbidden, notFound } from '../../lib/errors.js'

/** Insère questions et choix d'un quiz normalisé (validateQuiz) dans une transaction. */
async function insertQuestions(tx, quizId, quiz) {
  const qRows = await tx
    .insert(questions)
    .values(
      quiz.questions.map((q, position) => ({
        quizId,
        position,
        text: q.text,
        timeLimitS: q.timeLimit,
        points: q.points
      }))
    )
    .returning({ id: questions.id, position: questions.position })
  const byPos = new Map(qRows.map(r => [r.position, r.id]))
  const cRows = quiz.questions.flatMap((q, position) =>
    q.choices.map((label, i) => ({
      questionId: byPos.get(position),
      position: i,
      label,
      isCorrect: q.correct.includes(i)
    }))
  )
  await tx.insert(choices).values(cRows)
}

export async function createQuiz(ownerId, quiz, parentQuizId = null) {
  return db.transaction(async tx => {
    const [row] = await tx
      .insert(quizzes)
      .values({
        ownerId,
        title: quiz.title,
        description: quiz.description,
        defaultTimeLimit: quiz.defaultTimeLimit,
        parentQuizId
      })
      .returning()
    await insertQuestions(tx, row.id, quiz)
    return row
  })
}

/** Vérifie l'existence et la propriété d'un quiz non archivé. */
export async function getOwnedQuiz(ownerId, quizId, { allowArchived = false } = {}) {
  const quiz = await db.query.quizzes.findFirst({ where: eq(quizzes.id, quizId) })
  if (!quiz || (!allowArchived && quiz.archivedAt)) throw notFound()
  if (quiz.ownerId !== ownerId) throw forbidden()
  return quiz
}

export async function listQuizzes(ownerId, { search, limit = 50, offset = 0 }) {
  const where = and(
    eq(quizzes.ownerId, ownerId),
    isNull(quizzes.archivedAt),
    search ? ilike(quizzes.title, `%${search.replace(/[%_]/g, '\\$&')}%`) : undefined
  )
  const rows = await db
    .select({
      id: quizzes.id,
      title: quizzes.title,
      description: quizzes.description,
      defaultTimeLimit: quizzes.defaultTimeLimit,
      createdAt: quizzes.createdAt,
      updatedAt: quizzes.updatedAt,
      questionCount: sql`(select count(*)::int from questions qc where qc.quiz_id = "quizzes"."id")`,
      multipleCount: sql`(select count(*)::int from questions q where q.quiz_id = "quizzes"."id"
        and (select count(*) from choices c where c.question_id = q.id and c.is_correct) > 1)`
    })
    .from(quizzes)
    .where(where)
    .orderBy(desc(quizzes.updatedAt))
    .limit(limit)
    .offset(offset)

  const [{ total }] = await db.select({ total: count() }).from(quizzes).where(where)

  // Dernière session jouée de chaque quiz (date + nombre de joueurs).
  const ids = rows.map(r => r.id)
  const last = ids.length
    ? await db
        .selectDistinctOn([sessions.quizId], {
          quizId: sessions.quizId,
          sessionId: sessions.id,
          at: sessions.startedAt,
          status: sessions.status,
          playerCount: sql`(select count(*)::int from players p where p.session_id = "sessions"."id" and p.kicked_at is null)`
        })
        .from(sessions)
        .where(and(inArray(sessions.quizId, ids), eq(sessions.status, 'FINISHED')))
        .orderBy(sessions.quizId, desc(sessions.startedAt))
    : []
  const lastByQuiz = new Map(last.map(l => [l.quizId, l]))

  return {
    total,
    items: rows.map(r => ({
      ...r,
      lastSession: lastByQuiz.get(r.id)
        ? {
            id: lastByQuiz.get(r.id).sessionId,
            at: lastByQuiz.get(r.id).at,
            playerCount: lastByQuiz.get(r.id).playerCount
          }
        : null
    }))
  }
}

/** Quiz complet (questions + choix ordonnés), au format d'affichage. */
export async function loadQuizContent(quizId) {
  const quiz = await db.query.quizzes.findFirst({
    where: eq(quizzes.id, quizId),
    with: {
      questions: {
        orderBy: asc(questions.position),
        with: { choices: { orderBy: asc(choices.position) } }
      }
    }
  })
  if (!quiz) return null
  return {
    id: quiz.id,
    ownerId: quiz.ownerId,
    title: quiz.title,
    description: quiz.description,
    defaultTimeLimit: quiz.defaultTimeLimit,
    archivedAt: quiz.archivedAt,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
    questions: quiz.questions.map(q => {
      const correct = q.choices.filter(c => c.isCorrect).map(c => c.position)
      return {
        id: q.id,
        position: q.position,
        text: q.text,
        timeLimit: q.timeLimitS,
        points: q.points,
        choices: q.choices.map(c => c.label),
        correct,
        multiple: correct.length > 1
      }
    })
  }
}

export async function getQuiz(ownerId, quizId) {
  await getOwnedQuiz(ownerId, quizId)
  return loadQuizContent(quizId)
}

/** Export au format d'import (pour réimporter ou modifier hors de l'app). */
export async function exportQuiz(ownerId, quizId) {
  const quiz = await getQuiz(ownerId, quizId)
  return {
    version: 1,
    title: quiz.title,
    ...(quiz.description ? { description: quiz.description } : {}),
    defaultTimeLimit: quiz.defaultTimeLimit,
    questions: quiz.questions.map(q => ({
      text: q.text,
      timeLimit: q.timeLimit,
      points: q.points,
      choices: q.choices,
      correct: q.correct
    }))
  }
}

async function hasSessions(quizId) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(sessions)
    .where(eq(sessions.quizId, quizId))
  return n > 0
}

async function assertNoActiveSession(quizId) {
  const active = await db.query.sessions.findFirst({
    where: and(
      eq(sessions.quizId, quizId),
      inArray(sessions.status, ['LOBBY', 'QUESTION', 'REVEAL', 'LEADERBOARD'])
    )
  })
  if (active) throw new AppError(ERROR_CODES.SESSION_ALREADY_ACTIVE, 409, 'Une session de ce quiz est en cours.')
}

/**
 * Remplace le contenu d'un quiz par un nouveau JSON.
 * Un quiz déjà joué n'est jamais modifié en place : on crée une copie
 * (parent_quiz_id) et on archive l'original, pour garder des stats justes.
 */
export async function replaceQuiz(ownerId, quizId, quiz) {
  await getOwnedQuiz(ownerId, quizId)
  await assertNoActiveSession(quizId)
  if (await hasSessions(quizId)) {
    const copy = await createQuiz(ownerId, quiz, quizId)
    await db.update(quizzes).set({ archivedAt: new Date() }).where(eq(quizzes.id, quizId))
    return { quiz: copy, copied: true }
  }
  const updated = await db.transaction(async tx => {
    await tx.delete(questions).where(eq(questions.quizId, quizId))
    const [row] = await tx
      .update(quizzes)
      .set({
        title: quiz.title,
        description: quiz.description,
        defaultTimeLimit: quiz.defaultTimeLimit,
        updatedAt: new Date()
      })
      .where(eq(quizzes.id, quizId))
      .returning()
    await insertQuestions(tx, quizId, quiz)
    return row
  })
  return { quiz: updated, copied: false }
}

export async function duplicateQuiz(ownerId, quizId) {
  const content = await getQuiz(ownerId, quizId)
  return createQuiz(ownerId, {
    title: `${content.title} (copie)`.slice(0, 120),
    description: content.description,
    defaultTimeLimit: content.defaultTimeLimit,
    questions: content.questions
  })
}

export async function archiveQuiz(ownerId, quizId) {
  await getOwnedQuiz(ownerId, quizId)
  await assertNoActiveSession(quizId)
  await db.update(quizzes).set({ archivedAt: new Date() }).where(eq(quizzes.id, quizId))
}
