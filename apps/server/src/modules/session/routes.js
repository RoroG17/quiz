import { Router } from 'express'
import { z } from 'zod'
import { asyncRoute } from '../../lib/errors.js'
import { limiter } from '../../lib/rateLimit.js'
import { requireAuth } from '../auth/middleware.js'
import * as sessionService from './service.js'

const uuidParam = z.object({ id: z.string().uuid() })
const pinParam = z.object({ pin: z.string().regex(/^\d{6}$/) })

/** Routes montées sous /quizzes/:id/sessions */
export const quizSessionsRouter = Router({ mergeParams: true })
quizSessionsRouter.use(requireAuth)

quizSessionsRouter.post(
  '/',
  asyncRoute(async (req, res) => {
    const { id } = uuidParam.parse(req.params)
    res.status(201).json(await sessionService.createSession(req.user.id, id))
  })
)

quizSessionsRouter.get(
  '/',
  asyncRoute(async (req, res) => {
    const { id } = uuidParam.parse(req.params)
    res.json({ sessions: await sessionService.listQuizSessions(req.user.id, id) })
  })
)

/** Routes montées sous /sessions */
export const sessionRouter = Router()

sessionRouter.get(
  '/:pin/public',
  limiter({ limit: 10 }),
  asyncRoute(async (req, res) => {
    const { pin } = pinParam.parse(req.params)
    res.json(await sessionService.getPublicSession(pin))
  })
)

sessionRouter.get(
  '/',
  requireAuth,
  asyncRoute(async (req, res) => {
    res.json({ sessions: await sessionService.listHostSessions(req.user.id) })
  })
)

sessionRouter.get(
  '/active',
  requireAuth,
  asyncRoute(async (req, res) => {
    const row = await sessionService.findActiveSessionForHost(req.user.id)
    res.json({ session: row ? await sessionService.describeSession(row) : null })
  })
)

sessionRouter.get(
  '/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { id } = uuidParam.parse(req.params)
    const row = await sessionService.getHostSession(req.user.id, id)
    res.json({ session: await sessionService.describeSession(row) })
  })
)
