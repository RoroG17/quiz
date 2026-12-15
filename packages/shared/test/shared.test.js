import { describe, expect, it } from 'vitest'
import {
  computePoints,
  isAnswerCorrect,
  nicknameError,
  normalizeAnswer,
  normalizeNickname,
  rankPlayers,
  sameSet,
  validateQuiz,
  validateQuizText,
  QUIZ_TEMPLATE
} from '../src/index.js'

describe('computePoints', () => {
  it('donne 0 pour une réponse fausse', () => {
    expect(computePoints(false, 1000, 20000, 1000)).toBe(0)
  })
  it('donne 875 pour 5 s sur 20 s à 1000 points', () => {
    expect(computePoints(true, 5000, 20000, 1000)).toBe(875)
  })
  it('borne entre 50 % et 100 %', () => {
    expect(computePoints(true, 0, 20000, 1000)).toBe(1000)
    expect(computePoints(true, 99999, 20000, 1000)).toBe(500)
    expect(computePoints(true, -50, 20000, 1000)).toBe(1000)
  })
})

describe('réponses', () => {
  it('compare des ensembles', () => {
    expect(sameSet([2, 0], [0, 2])).toBe(true)
    expect(sameSet([0], [0, 2])).toBe(false)
  })
  it('tout ou rien', () => {
    expect(isAnswerCorrect([0, 2], [0, 2])).toBe(true)
    expect(isAnswerCorrect([0], [0, 2])).toBe(false)
    expect(isAnswerCorrect([0, 1, 2], [0, 2])).toBe(false)
    expect(isAnswerCorrect([], [0])).toBe(false)
  })
  it('normalise et refuse les réponses invalides', () => {
    expect(normalizeAnswer([2, 0, 2], 4, true)).toEqual([0, 2])
    expect(normalizeAnswer([0, 1], 4, false)).toBeNull()
    expect(normalizeAnswer([4], 4, true)).toBeNull()
    expect(normalizeAnswer([], 4, true)).toBeNull()
    expect(normalizeAnswer([1.5], 4, true)).toBeNull()
  })
})

describe('rankPlayers', () => {
  it('trie par score, puis temps, puis arrivée, et retire les exclus', () => {
    const ranked = rankPlayers([
      { id: 'a', score: 900, correctMs: 9000, joinedAt: '2026-01-01T10:00:00Z' },
      { id: 'b', score: 1200, correctMs: 15000, joinedAt: '2026-01-01T10:00:01Z' },
      { id: 'c', score: 900, correctMs: 4000, joinedAt: '2026-01-01T10:00:02Z' },
      { id: 'd', score: 2000, correctMs: 1000, joinedAt: '2026-01-01T10:00:03Z', kicked: true }
    ])
    expect(ranked.map(p => p.id)).toEqual(['b', 'c', 'a'])
    expect(ranked.map(p => p.rank)).toEqual([1, 2, 3])
  })
  it('donne le même rang aux ex aequo parfaits', () => {
    const ranked = rankPlayers([
      { id: 'a', score: 500, correctMs: 1000, joinedAt: '2026-01-01T10:00:00Z' },
      { id: 'b', score: 500, correctMs: 1000, joinedAt: '2026-01-01T10:00:01Z' }
    ])
    expect(ranked.map(p => p.rank)).toEqual([1, 1])
  })
})

describe('validateQuiz', () => {
  it('accepte le modèle et calcule multiple', () => {
    const r = validateQuiz(QUIZ_TEMPLATE)
    expect(r.ok).toBe(true)
    expect(r.quiz.questions[0].multiple).toBe(false)
    expect(r.quiz.questions[1].multiple).toBe(true)
    expect(r.quiz.questions[1].timeLimit).toBe(20)
  })
  it('signale chaque erreur avec son chemin', () => {
    const r = validateQuiz({
      title: 'T',
      questions: [
        { text: 'Q1', choices: ['a', 'b', 'c', 'd', 'e'], correct: [0] },
        { text: 'Q2', choices: ['a', 'b'], correct: [4] },
        { text: 'Q3', choices: ['a', 'A'], correct: [] }
      ]
    })
    expect(r.ok).toBe(false)
    const paths = r.errors.map(e => e.path)
    expect(paths).toContain('questions[0].choices')
    expect(paths).toContain('questions[1].correct')
    expect(paths).toContain('questions[2].choices')
    expect(paths).toContain('questions[2].correct')
    expect(r.errors.find(e => e.path === 'questions[0].choices').message).toBe(
      '5 choix fournis, 4 maximum'
    )
  })
  it('refuse un JSON illisible', () => {
    const r = validateQuizText('{ pas du json')
    expect(r.ok).toBe(false)
    expect(r.errors[0].path).toBe('(fichier)')
  })
})

describe('pseudos', () => {
  it('normalise les espaces', () => {
    expect(normalizeNickname('  Léa   B ')).toBe('Léa B')
  })
  it('valide', () => {
    expect(nicknameError('Mimi_42')).toBeNull()
    expect(nicknameError('Zébulon')).toBeNull()
    expect(nicknameError('a')).not.toBeNull()
    expect(nicknameError('<script>')).not.toBeNull()
    expect(nicknameError('Le Connard')).not.toBeNull()
  })
})
