import { describe, expect, it, vi } from 'vitest'
import { Game } from '../src/realtime/Game.js'

function makeGame() {
  let now = 1_000_000
  const events = []
  const store = {
    updateSession: vi.fn(async () => {}),
    insertAnswer: vi.fn(async () => {}),
    insertAnswers: vi.fn(async () => {}),
    kickPlayer: vi.fn(async () => {})
  }
  const out = {
    room: (e, d) => events.push({ to: 'room', e, d }),
    host: (e, d) => events.push({ to: 'host', e, d }),
    player: (id, e, d) => events.push({ to: id, e, d })
  }
  const quiz = {
    title: 'T',
    questions: [
      { id: 'q1', text: 'Q1', timeLimit: 20, points: 1000, choices: ['a', 'b', 'c', 'd'], correct: [1], multiple: false },
      { id: 'q2', text: 'Q2', timeLimit: 20, points: 1000, choices: ['a', 'b', 'c', 'd'], correct: [0, 2], multiple: true }
    ]
  }
  const game = new Game({
    session: { id: 's1', pin: '123456', hostId: 'h', status: 'LOBBY', currentIndex: -1, locked: false },
    quiz,
    store,
    out,
    clock: () => now
  })
  for (const id of ['p1', 'p2']) {
    game.addPlayer({ id, nickname: id, joinedAt: new Date(now) })
    game.connect(id)
  }
  return { game, events, store, tick: ms => (now += ms) }
}

describe('Game', () => {
  it('ne divulgue jamais la bonne réponse avant la révélation', async () => {
    const { game, events } = makeGame()
    await game.start()
    const show = events.find(e => e.e === 'question:show')
    expect(JSON.stringify(show.d)).not.toMatch(/correct/i)
    clearTimeout(game.timer)
  })

  it('calcule les points selon la rapidité et ferme quand tout le monde a répondu', async () => {
    const { game, events, tick } = makeGame()
    await game.start()
    tick(5000)
    await game.answer('p1', 'q1', [1])
    expect(game.status).toBe('QUESTION')
    await game.answer('p2', 'q1', [0])
    await vi.waitFor(() => expect(game.status).toBe('REVEAL'))
    expect(game.players.get('p1').score).toBe(875)
    expect(game.players.get('p2').score).toBe(0)
    const reveal = events.find(e => e.e === 'question:reveal')
    expect(reveal.d.correctIndexes).toEqual([1])
    expect(reveal.d.distribution).toEqual([1, 1, 0, 0])
    const r1 = events.find(e => e.e === 'player:result' && e.to === 'p1')
    expect(r1.d).toMatchObject({ isCorrect: true, points: 875, rank: 1 })
  })

  it('refuse double réponse, réponse tardive et réponse multiple sur question simple', async () => {
    const { game, tick } = makeGame()
    await game.start()
    await expect(game.answer('p1', 'q1', [0, 1])).rejects.toMatchObject({ code: 'INVALID_ANSWER' })
    await game.answer('p1', 'q1', [1])
    await expect(game.answer('p1', 'q1', [2])).rejects.toMatchObject({ code: 'ALREADY_ANSWERED' })
    tick(21_000)
    await expect(game.answer('p2', 'q1', [1])).rejects.toMatchObject({ code: 'TOO_LATE' })
    clearTimeout(game.timer)
  })

  it('applique le tout ou rien sur les questions multiples', async () => {
    const { game, tick } = makeGame()
    await game.start()
    await game.answer('p1', 'q1', [1])
    await game.answer('p2', 'q1', [1])
    await vi.waitFor(() => expect(game.status).toBe('REVEAL'))
    await game.next()
    expect(game.index).toBe(1)
    tick(3000) // pop-up « plusieurs réponses »
    await game.answer('p1', 'q2', [2, 0])
    await game.answer('p2', 'q2', [0])
    await vi.waitFor(() => expect(game.status).toBe('REVEAL'))
    expect(game.round.get('p1').isCorrect).toBe(true)
    expect(game.round.get('p2').isCorrect).toBe(false)
  })

  it('enregistre les absents à 0 point et termine après la dernière question', async () => {
    const { game, store, events } = makeGame()
    await game.start()
    await game.answer('p1', 'q1', [1])
    await game.close()
    expect(store.insertAnswers).toHaveBeenCalledWith([
      expect.objectContaining({ playerId: 'p2', choiceIndexes: [], points: 0 })
    ])
    await game.showLeaderboard()
    await game.next()
    await game.close()
    await game.next()
    expect(game.status).toBe('FINISHED')
    const final = events.find(e => e.e === 'player:final' && e.to === 'p1')
    expect(final.d).toMatchObject({ rank: 1, totalQuestions: 2 })
  })

  it('un joueur arrivé pendant une question joue à partir de la suivante', async () => {
    const { game } = makeGame()
    await game.start()
    game.addPlayer({ id: 'late', nickname: 'late' })
    game.connect('late')
    await expect(game.answer('late', 'q1', [1])).rejects.toMatchObject({ code: 'WRONG_STATE' })
    await game.answer('p1', 'q1', [1])
    await game.answer('p2', 'q1', [1])
    await vi.waitFor(() => expect(game.status).toBe('REVEAL'))
    expect(game.round.has('late')).toBe(false)
  })

  it('affiche une pop-up avant une question multiple : minuteur décalé, réponses refusées pendant', async () => {
    const { game, events, tick } = makeGame()
    await game.start()
    const q1 = events.find(e => e.e === 'question:show').d
    expect(q1.startsAt).toBe(q1.serverNow)
    await game.answer('p1', 'q1', [1])
    await game.answer('p2', 'q1', [1])
    await vi.waitFor(() => expect(game.status).toBe('REVEAL'))
    await game.next()
    const q2 = events.filter(e => e.e === 'question:show').at(-1).d
    expect(q2.startsAt - q2.serverNow).toBe(3000)
    expect(q2.endsAt - q2.startsAt).toBe(20_000)
    await expect(game.answer('p1', 'q2', [0, 2])).rejects.toMatchObject({ code: 'WRONG_STATE' })
    tick(3000)
    await game.answer('p1', 'q2', [0, 2])
    expect(game.round.get('p1').points).toBe(1000)
    clearTimeout(game.timer)
  })
})
