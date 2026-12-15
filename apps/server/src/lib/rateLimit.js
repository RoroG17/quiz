import { rateLimit } from 'express-rate-limit'
import { ERROR_CODES, ERROR_MESSAGES } from '@quiz/shared'
import { config } from '../config.js'

/** Limiteur au format d'erreur de l'API ; désactivé pendant les tests. */
export function limiter({ windowMs = 60_000, limit }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.isTest,
    handler: (req, res) =>
      res.status(429).json({
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: ERROR_MESSAGES.RATE_LIMITED
        }
      })
  })
}
