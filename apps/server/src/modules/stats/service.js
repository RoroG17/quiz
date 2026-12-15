import { sql } from 'drizzle-orm'
import { CHOICE_LETTERS, rankPlayers } from '@quiz/shared'
import { db } from '../../db/client.js'
import { notFound } from '../../lib/errors.js'
import { getHostSession } from '../session/service.js'

const rows = async query => (await db.execute(query)).rows

/** Statistiques d'une session (spec technique, section 10). */
export async function getSessionStats(hostId, sessionId) {
  const session = await getHostSession(hostId, sessionId)

  const [quiz] = await rows(sql`select id, title from quizzes where id = ${session.quizId}`)
  if (!quiz) throw notFound()

  const perQuestion = await rows(sql`
    select q.id, q.position, q.text, q.time_limit_s as "timeLimit",
           count(a.id)::int as answers,
           count(a.id) filter (where a.is_correct)::int as correct,
           count(a.id) filter (where cardinality(a.choice_indexes) = 0)::int as "noAnswer",
           round(avg(a.response_ms) filter (where cardinality(a.choice_indexes) > 0))::int as "avgMs",
           (select count(*)::int from choices c where c.question_id = q.id and c.is_correct) > 1 as multiple
    from questions q
    left join answers a on a.question_id = q.id and a.session_id = ${sessionId}
    where q.quiz_id = ${session.quizId}
    group by q.id
    order by q.position`)

  const distribution = await rows(sql`
    select c.question_id as "questionId", c.position, c.label, c.is_correct as "isCorrect",
           count(a.id)::int as votes
    from choices c
    join questions q on q.id = c.question_id
    left join answers a on a.question_id = c.question_id
                        and a.session_id = ${sessionId}
                        and c.position = any(a.choice_indexes)
    where q.quiz_id = ${session.quizId}
    group by c.id, q.position
    order by q.position, c.position`)

  const playerRows = await rows(sql`
    select p.id, p.nickname, p.score, p.joined_at as "joinedAt", p.kicked_at as "kickedAt",
           count(a.id) filter (where a.is_correct)::int as "correctCount",
           coalesce(sum(a.response_ms) filter (where a.is_correct), 0)::int as "correctMs"
    from players p
    left join answers a on a.player_id = p.id
    where p.session_id = ${sessionId}
    group by p.id`)

  const ranked = rankPlayers(playerRows.map(p => ({ ...p, kicked: Boolean(p.kickedAt) })))
  const questions = perQuestion.map(q => ({
    ...q,
    successRate: q.answers ? Math.round((100 * q.correct) / q.answers) : null,
    choices: distribution
      .filter(d => d.questionId === q.id)
      .map(d => ({ letter: CHOICE_LETTERS[d.position], label: d.label, isCorrect: d.isCorrect, votes: d.votes }))
  }))

  const totalAnswers = questions.reduce((s, q) => s + q.answers, 0)
  const totalCorrect = questions.reduce((s, q) => s + q.correct, 0)
  const scores = ranked.map(p => p.score).sort((a, b) => a - b)
  const median = scores.length
    ? scores.length % 2
      ? scores[(scores.length - 1) / 2]
      : Math.round((scores[scores.length / 2 - 1] + scores[scores.length / 2]) / 2)
    : 0

  return {
    session: {
      id: session.id,
      pin: session.pin,
      status: session.status,
      startedAt: session.startedAt,
      endedAt: session.endedAt
    },
    quiz,
    summary: {
      playerCount: ranked.length,
      successRate: totalAnswers ? Math.round((100 * totalCorrect) / totalAnswers) : null,
      averageScore: ranked.length ? Math.round(scores.reduce((s, x) => s + x, 0) / ranked.length) : 0,
      medianScore: median,
      durationMs:
        session.startedAt && session.endedAt
          ? new Date(session.endedAt).getTime() - new Date(session.startedAt).getTime()
          : null
    },
    questions,
    leaderboard: ranked.map(p => ({
      id: p.id,
      rank: p.rank,
      nickname: p.nickname,
      score: p.score,
      correctCount: p.correctCount
    }))
  }
}

/** Détail des réponses d'un joueur. */
export async function getPlayerDetail(hostId, sessionId, playerId) {
  await getHostSession(hostId, sessionId)
  const [player] = await rows(sql`
    select id, nickname, score from players where id = ${playerId} and session_id = ${sessionId}`)
  if (!player) throw notFound()
  const answers = await rows(sql`
    select q.position, q.text, a.choice_indexes as "choiceIndexes", a.is_correct as "isCorrect",
           a.response_ms as "responseMs", a.points,
           array(select c.label from choices c where c.question_id = q.id order by c.position) as labels,
           array(select c.position from choices c where c.question_id = q.id and c.is_correct order by c.position) as correct
    from answers a
    join questions q on q.id = a.question_id
    where a.player_id = ${playerId}
    order by q.position`)
  return { player, answers }
}

const csvCell = v => {
  const s = v === null || v === undefined ? '' : String(v)
  // Neutralise les formules (injection CSV) et échappe les guillemets.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Export CSV : une ligne par joueur et par question (séparateur ; pour Excel FR). */
export async function exportSessionCsv(hostId, sessionId) {
  await getHostSession(hostId, sessionId)
  const data = await rows(sql`
    select p.nickname, q.position + 1 as num, q.text, a.choice_indexes as "choiceIndexes",
           a.is_correct as "isCorrect", a.response_ms as "responseMs", a.points
    from answers a
    join players p on p.id = a.player_id
    join questions q on q.id = a.question_id
    where a.session_id = ${sessionId}
    order by p.nickname, q.position`)
  const header = ['Pseudo', 'Question', 'Intitulé', 'Choix cochés', 'Juste', 'Temps (ms)', 'Points']
  const lines = [header.map(csvCell).join(';')]
  for (const r of data) {
    lines.push(
      [
        r.nickname,
        r.num,
        r.text,
        r.choiceIndexes.map(i => CHOICE_LETTERS[i]).join('+') || '—',
        r.isCorrect ? 'oui' : 'non',
        r.responseMs,
        r.points
      ]
        .map(csvCell)
        .join(';')
    )
  }
  return '﻿' + lines.join('\r\n') + '\r\n'
}
