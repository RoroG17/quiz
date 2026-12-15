import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { pinoHttp } from 'pino-http'
import { sql } from 'drizzle-orm'
import { ERROR_CODES, LIMITS } from '@quiz/shared'
import { config } from './config.js'
import { db } from './db/client.js'
import { AppError, errorHandler } from './lib/errors.js'
import { logger } from './lib/logger.js'
import { authRouter } from './modules/auth/routes.js'
import { quizRouter } from './modules/quiz/routes.js'
import { quizSessionsRouter, sessionRouter } from './modules/session/routes.js'
import { statsRouter } from './modules/stats/routes.js'

/** Vérifie l'en-tête Origin des requêtes qui modifient des données (anti-CSRF). */
function checkOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const origin = req.get('origin')
  if (!origin) return next() // appels serveur à serveur, outils, tests
  if (config.corsOrigins.includes(origin)) return next()
  // Derrière le proxy Netlify, l'origine est celle du front : déjà dans la liste.
  next(new AppError(ERROR_CODES.FORBIDDEN, 403, 'Origine non autorisée.'))
}

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  // alwaysdata et le proxy Netlify sont devant l'application.
  app.set('trust proxy', config.isProd ? 2 : false)

  app.use(helmet())
  app.use(cors({ origin: config.corsOrigins, credentials: true }))
  app.use(
    pinoHttp({
      logger,
      autoLogging: !config.isTest,
      serializers: {
        req: req => ({ method: req.method, url: req.url }),
        res: res => ({ status: res.statusCode })
      }
    })
  )
  app.use(express.json({ limit: LIMITS.IMPORT_MAX_BYTES }))
  app.use(cookieParser())

  app.get('/health', async (req, res) => {
    try {
      await db.execute(sql`select 1`)
      res.json({ status: 'ok' })
    } catch {
      res.status(503).json({ status: 'db_unreachable' })
    }
  })

  const api = express.Router()
  api.use(checkOrigin)
  api.use('/auth', authRouter)
  api.use('/quizzes/:id/sessions', quizSessionsRouter)
  api.use('/quizzes', quizRouter)
  api.use('/sessions', sessionRouter)
  api.use('/sessions', statsRouter)
  api.use((req, res, next) => next(new AppError(ERROR_CODES.NOT_FOUND, 404)))
  app.use('/api/v1', api)

  app.use(errorHandler)
  return app
}
