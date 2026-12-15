import request from 'supertest'
import { createApp } from '../src/app.js'

export const app = createApp()

let n = 0
/** Crée un compte et renvoie un agent supertest connecté (cookies conservés). */
export async function signedInAgent(name = 'Hôte') {
  const agent = request.agent(app)
  n++
  const res = await agent
    .post('/api/v1/auth/register')
    .send({ email: `user${n}-${Date.now()}@test.fr`, password: 'motdepasse', displayName: name })
  if (res.status !== 201) throw new Error(JSON.stringify(res.body))
  return { agent, user: res.body.user }
}

export const sampleQuiz = {
  title: 'Quiz de test',
  defaultTimeLimit: 10,
  questions: [
    { text: 'Q1 simple', choices: ['A', 'B', 'C', 'D'], correct: [1] },
    { text: 'Q2 multiple', choices: ['A', 'B', 'C', 'D'], correct: [0, 2] },
    { text: 'Q3 vrai/faux', choices: ['Vrai', 'Faux'], correct: [0], points: 500 }
  ]
}
