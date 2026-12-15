import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { app, sampleQuiz, signedInAgent } from './helpers.js'

describe('auth', () => {
  it('inscrit, connecte, refuse un email déjà pris et un mauvais mot de passe', async () => {
    const email = `a${Date.now()}@test.fr`
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password: 'motdepasse', displayName: 'A' })
    expect(reg.status).toBe(201)
    expect(reg.headers['set-cookie'].join(';')).toMatch(/quiz_access=.*HttpOnly/)

    const dup = await request(app)
      .post('/api/v1/auth/register')
      .send({ email, password: 'motdepasse', displayName: 'A' })
    expect(dup.status).toBe(409)
    expect(dup.body.error.code).toBe('EMAIL_TAKEN')

    const bad = await request(app).post('/api/v1/auth/login').send({ email, password: 'mauvais!!' })
    expect(bad.status).toBe(401)

    const agent = request.agent(app)
    const ok = await agent.post('/api/v1/auth/login').send({ email, password: 'motdepasse' })
    expect(ok.status).toBe(200)
    const me = await agent.get('/api/v1/auth/me')
    expect(me.body.user.email).toBe(email)
    const refreshed = await agent.post('/api/v1/auth/refresh')
    expect(refreshed.status).toBe(200)
    const token = await agent.get('/api/v1/auth/socket-token')
    expect(token.body.token).toBeTruthy()
  })

  it('exige une connexion', async () => {
    const res = await request(app).get('/api/v1/quizzes')
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHENTICATED')
  })
})

describe('quiz', () => {
  it('valide, importe, liste, protège et archive', async () => {
    const { agent } = await signedInAgent()

    const invalid = await agent.post('/api/v1/quizzes/import').send({
      title: 'X',
      questions: [{ text: 'Q', choices: ['a', 'b', 'c', 'd', 'e'], correct: [9] }]
    })
    expect(invalid.status).toBe(400)
    expect(invalid.body.error.code).toBe('QUIZ_INVALID')
    expect(invalid.body.error.details.map(d => d.path)).toContain('questions[0].choices')

    const created = await agent.post('/api/v1/quizzes/import').send(sampleQuiz)
    expect(created.status).toBe(201)
    const id = created.body.quiz.id

    const list = await agent.get('/api/v1/quizzes')
    expect(list.body.items).toHaveLength(1)
    expect(list.body.items[0].questionCount).toBe(3)
    expect(list.body.items[0].multipleCount).toBe(1)

    const detail = await agent.get(`/api/v1/quizzes/${id}`)
    expect(detail.body.quiz.questions[1]).toMatchObject({ multiple: true, correct: [0, 2] })

    const other = await signedInAgent('Autre')
    const forbidden = await other.agent.get(`/api/v1/quizzes/${id}`)
    expect(forbidden.status).toBe(403)

    const dup = await agent.post(`/api/v1/quizzes/${id}/duplicate`)
    expect(dup.status).toBe(201)

    const replaced = await agent.put(`/api/v1/quizzes/${id}`).send({ ...sampleQuiz, title: 'Renommé' })
    expect(replaced.body.copied).toBe(false)
    expect(replaced.body.quiz.title).toBe('Renommé')

    const del = await agent.delete(`/api/v1/quizzes/${id}`)
    expect(del.status).toBe(204)
    const after = await agent.get('/api/v1/quizzes')
    expect(after.body.items).toHaveLength(1)
  })

  it('sert le modèle sans compte', async () => {
    const res = await request(app).get('/api/v1/quizzes/template')
    expect(res.status).toBe(200)
    expect(res.body.questions.length).toBeGreaterThan(0)
  })

  it('refuse un fichier trop gros', async () => {
    const { agent } = await signedInAgent()
    const res = await agent
      .post('/api/v1/quizzes/import')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ title: 'x'.repeat(1_100_000) }))
    expect(res.status).toBe(413)
  })
})

describe('sessions', () => {
  it('crée une session, refuse une deuxième active, expose le PIN public', async () => {
    const { agent } = await signedInAgent()
    const quiz = await agent.post('/api/v1/quizzes/import').send(sampleQuiz)
    const res = await agent.post(`/api/v1/quizzes/${quiz.body.quiz.id}/sessions`)
    expect(res.status).toBe(201)
    expect(res.body.pin).toMatch(/^\d{6}$/)
    expect(res.body.joinUrl).toContain(`pin=${res.body.pin}`)
    expect(res.body.qrCodeDataUrl).toMatch(/^data:image\/png/)

    const again = await agent.post(`/api/v1/quizzes/${quiz.body.quiz.id}/sessions`)
    expect(again.status).toBe(409)

    const pub = await request(app).get(`/api/v1/sessions/${res.body.pin}/public`)
    expect(pub.body).toMatchObject({ title: 'Quiz de test', status: 'LOBBY' })

    const none = await request(app).get('/api/v1/sessions/000000/public')
    expect([404, 200]).toContain(none.status)
  })
})
