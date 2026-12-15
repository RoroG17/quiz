import { createServer } from 'node:http'
import { io as connect } from 'socket.io-client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { stripBasePath } from '../src/lib/basePath.js'
import { createGateway } from '../src/realtime/gateway.js'
import { app } from './helpers.js'

let server, gateway, url

beforeAll(async () => {
  server = createServer(app)
  gateway = createGateway(server)
  stripBasePath(server, '/quiz')
  await new Promise(r => server.listen(0, r))
  url = `http://localhost:${server.address().port}`
})

afterAll(async () => {
  gateway.io.close()
  await new Promise(r => server.close(r))
})

describe('BASE_PATH', () => {
  it('répond avec ou sans le préfixe', async () => {
    expect((await request(server).get('/quiz/health')).body.status).toBe('ok')
    expect((await request(server).get('/health')).body.status).toBe('ok')
    expect((await request(server).get('/quiz/api/v1/quizzes/template')).status).toBe(200)
    expect((await request(server).get('/quizzes/health')).status).toBe(404)
  })

  it('accepte Socket.io sous le préfixe', async () => {
    const s = connect(url, { path: '/quiz/socket.io', transports: ['websocket'] })
    await new Promise((resolve, reject) => {
      s.on('connect', resolve)
      s.on('connect_error', reject)
    })
    s.close()
  })

  it('accepte Socket.io en polling sous le préfixe', async () => {
    const res = await request(server).get('/quiz/socket.io/?EIO=4&transport=polling')
    expect(res.status).toBe(200)
    expect(res.text).toMatch(/"sid"/)
  })
})
