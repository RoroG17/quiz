import { Router } from 'express'
import { z } from 'zod'
import { ERROR_CODES, QUIZ_TEMPLATE, validateQuiz } from '@quiz/shared'
import { AppError, asyncRoute } from '../../lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import * as quizService from './service.js'

const listQuery = z.object({
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0)
})
const idParam = z.object({ id: z.string().uuid() })

function parseQuizBody(body) {
  const result = validateQuiz(body)
  if (!result.ok) {
    throw new AppError(
      ERROR_CODES.QUIZ_INVALID,
      400,
      `Le fichier contient ${result.errors.length} erreur${result.errors.length > 1 ? 's' : ''}`,
      result.errors
    )
  }
  return result.quiz
}

export const quizRouter = Router()

/** Modèle public, téléchargeable sans compte. */
quizRouter.get('/template', (req, res) => {
  res.setHeader('Content-Disposition', 'attachment; filename="modele-quiz.json"')
  res.json(QUIZ_TEMPLATE)
})

quizRouter.use(requireAuth)

quizRouter.post('/validate', (req, res) => {
  const quiz = parseQuizBody(req.body)
  res.json({ ok: true, quiz })
})

quizRouter.post(
  '/import',
  asyncRoute(async (req, res) => {
    const quiz = parseQuizBody(req.body)
    const row = await quizService.createQuiz(req.user.id, quiz)
    res.status(201).json({ quiz: row })
  })
)

quizRouter.get(
  '/',
  asyncRoute(async (req, res) => {
    const query = listQuery.parse(req.query)
    res.json(await quizService.listQuizzes(req.user.id, query))
  })
)

quizRouter.get(
  '/:id',
  asyncRoute(async (req, res) => {
    const { id } = idParam.parse(req.params)
    res.json({ quiz: await quizService.getQuiz(req.user.id, id) })
  })
)

quizRouter.get(
  '/:id/export',
  asyncRoute(async (req, res) => {
    const { id } = idParam.parse(req.params)
    const data = await quizService.exportQuiz(req.user.id, id)
    res.setHeader('Content-Disposition', 'attachment; filename="quiz.json"')
    res.json(data)
  })
)

quizRouter.put(
  '/:id',
  asyncRoute(async (req, res) => {
    const { id } = idParam.parse(req.params)
    const quiz = parseQuizBody(req.body)
    res.json(await quizService.replaceQuiz(req.user.id, id, quiz))
  })
)

quizRouter.post(
  '/:id/duplicate',
  asyncRoute(async (req, res) => {
    const { id } = idParam.parse(req.params)
    res.status(201).json({ quiz: await quizService.duplicateQuiz(req.user.id, id) })
  })
)

quizRouter.delete(
  '/:id',
  asyncRoute(async (req, res) => {
    const { id } = idParam.parse(req.params)
    await quizService.archiveQuiz(req.user.id, id)
    res.status(204).end()
  })
)
