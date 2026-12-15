import { createServer } from 'node:http'
import { io as connect } from 'socket.io-client'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createGateway } from '../src/realtime/gateway.js'
import { app, sampleQuiz, signedInAgent } from './helpers.js'

let server
let url
let gateway
const sockets = []

beforeAll(async () => {
  server = createServer(app)
  gateway = createGateway(server)
  await new Promise(r => server.listen(0, r))
  url = `http://localhost:${server.address().port}`
})

afterAll(async () => {
  sockets.forEach(s => s.close())
  gateway.io.close()
  await new Promise(r => server.close(r))
})

function client(token) {
  const s = connect(url, { transports: ['websocket'], auth: token ? { token } : {} })
  sockets.push(s)
  return s
}
const emit = (s, event, data) => new Promise(r => s.emit(event, data, r))
const next = (s, event) => new Promise(r => s.once(event, r))

describe('partie complète en temps réel', () => {
  it('1 hôte + 3 joueurs jouent un quiz entier', async () => {
    const { agent } = await signedInAgent()
    const quiz = await agent.post('/api/v1/quizzes/import').send(sampleQuiz)
    const session = (await agent.post(`/api/v1/quizzes/${quiz.body.quiz.id}/sessions`)).body
    const { token } = (await agent.get('/api/v1/auth/socket-token')).body

    const host = client(token)
    const joined = await emit(host, 'host:join', { sessionId: session.sessionId })
    expect(joined.ok).toBe(true)
    expect(joined.state.status).toBe('LOBBY')

    // Un joueur sans jeton ne peut pas piloter la partie.
    const intruder = client()
    const denied = await emit(intruder, 'host:join', { sessionId: session.sessionId })
    expect(denied).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' })

    const names = ['Alice', 'Bob', 'Chloé']
    const players = []
    for (const nickname of names) {
      const s = client()
      const res = await emit(s, 'player:join', { pin: session.pin, nickname })
      expect(res.ok).toBe(true)
      players.push({ s, ...res })
    }
    const taken = await emit(client(), 'player:join', { pin: session.pin, nickname: 'alice' })
    expect(taken.code).toBe('NICKNAME_TAKEN')

    // Question 1 (simple) : Alice juste, Bob faux, Chloé juste.
    const shown = next(players[0].s, 'question:show')
    expect((await emit(host, 'host:start', {})).ok).toBe(true)
    const q1 = await shown
    expect(q1.multiple).toBe(false)
    expect(q1).not.toHaveProperty('correctIndexes')
    const reveal1 = next(host, 'question:reveal')
    await emit(players[0].s, 'player:answer', { questionId: q1.questionId, choiceIndexes: [1] })
    const dup = await emit(players[0].s, 'player:answer', { questionId: q1.questionId, choiceIndexes: [1] })
    expect(dup.code).toBe('ALREADY_ANSWERED')
    await emit(players[1].s, 'player:answer', { questionId: q1.questionId, choiceIndexes: [0] })

    // Chloé recharge sa page en pleine question puis répond.
    players[2].s.close()
    const reloaded = client()
    const back = await emit(reloaded, 'player:rejoin', { pin: session.pin, reconnectToken: players[2].reconnectToken })
    expect(back.ok).toBe(true)
    expect(back.state.status).toBe('QUESTION')
    players[2].s = reloaded
    await emit(reloaded, 'player:answer', { questionId: q1.questionId, choiceIndexes: [1] })
    const r1 = await reveal1
    expect(r1.correctIndexes).toEqual([1])
    expect(r1.correctCount).toBe(2)

    // Question 2 (multiple).
    await emit(host, 'host:leaderboard', {})
    const shown2 = next(players[0].s, 'question:show')
    await emit(host, 'host:next', {})
    const q2 = await shown2
    expect(q2.multiple).toBe(true)
    const reveal2 = next(host, 'question:reveal')
    await emit(players[0].s, 'player:answer', { questionId: q2.questionId, choiceIndexes: [0, 2] })
    await emit(players[1].s, 'player:answer', { questionId: q2.questionId, choiceIndexes: [0] })
    await emit(players[2].s, 'player:answer', { questionId: q2.questionId, choiceIndexes: [0, 2] })
    const r2 = await reveal2
    expect(r2.distribution).toEqual([3, 0, 2, 0])

    // Question 3 puis fin.
    const shown3 = next(players[0].s, 'question:show')
    await emit(host, 'host:next', {})
    const q3 = await shown3
    const reveal3 = next(host, 'question:reveal')
    for (const p of players) await emit(p.s, 'player:answer', { questionId: q3.questionId, choiceIndexes: [0] })
    await reveal3
    const finished = next(host, 'session:finished')
    const final = next(players[1].s, 'player:final')
    await emit(host, 'host:next', {})
    const end = await finished
    expect(end.leaderboard.map(p => p.nickname)[2]).toBe('Bob')
    expect((await final).rank).toBe(3)

    // Statistiques et CSV cohérents avec la partie.
    const stats = await agent.get(`/api/v1/sessions/${session.sessionId}/stats`)
    expect(stats.body.summary.playerCount).toBe(3)
    expect(stats.body.questions.map(q => q.correct)).toEqual([2, 2, 3])
    expect(stats.body.questions[1].choices.map(c => c.votes)).toEqual([3, 0, 2, 0])
    const csv = await agent.get(`/api/v1/sessions/${session.sessionId}/export.csv`)
    expect(csv.text.trim().split('\r\n')).toHaveLength(1 + 9)
  })
})
