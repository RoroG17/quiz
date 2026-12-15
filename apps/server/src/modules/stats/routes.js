import { Router } from 'express'
import { z } from 'zod'
import { asyncRoute } from '../../lib/errors.js'
import { requireAuth } from '../auth/middleware.js'
import * as stats from './service.js'

const params = z.object({ id: z.string().uuid(), playerId: z.string().uuid().optional() })

/** Routes montées sous /sessions */
export const statsRouter = Router()

statsRouter.get(
  '/:id/stats',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { id } = params.parse(req.params)
    res.json(await stats.getSessionStats(req.user.id, id))
  })
)

statsRouter.get(
  '/:id/players/:playerId',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { id, playerId } = params.parse(req.params)
    res.json(await stats.getPlayerDetail(req.user.id, id, playerId))
  })
)

statsRouter.get(
  '/:id/export.csv',
  requireAuth,
  asyncRoute(async (req, res) => {
    const { id } = params.parse(req.params)
    const csv = await stats.exportSessionCsv(req.user.id, id)
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="session-${id.slice(0, 8)}.csv"`)
    res.send(csv)
  })
)
