import { ERROR_CODES, ERROR_MESSAGES, formatZodIssues } from '@quiz/shared'
import { ZodError } from 'zod'
import { logger } from './logger.js'

/** Erreur métier : un code (ERROR_CODES), un statut HTTP, des détails optionnels. */
export class AppError extends Error {
  constructor(code, status = 400, message, details) {
    super(message ?? ERROR_MESSAGES[code] ?? code)
    this.code = code
    this.status = status
    this.details = details
  }
}

export const notFound = (code = ERROR_CODES.NOT_FOUND) => new AppError(code, 404)
export const forbidden = () => new AppError(ERROR_CODES.FORBIDDEN, 403)
export const unauthenticated = () => new AppError(ERROR_CODES.UNAUTHENTICATED, 401)

/** Middleware Express final : format d'erreur unique (spec, section 6). */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    err = new AppError(
      ERROR_CODES.VALIDATION_ERROR,
      400,
      undefined,
      formatZodIssues(err)
    )
  }
  if (err?.type === 'entity.too.large') {
    err = new AppError(ERROR_CODES.PAYLOAD_TOO_LARGE, 413)
  }
  if (err?.type === 'entity.parse.failed') {
    err = new AppError(ERROR_CODES.VALIDATION_ERROR, 400, 'JSON invalide')
  }
  if (!(err instanceof AppError)) {
    logger.error({ err }, 'Erreur non gérée')
    err = new AppError(ERROR_CODES.INTERNAL, 500)
  }
  res.status(err.status).json({
    error: {
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {})
    }
  })
}

/**
 * Enveloppe une route async. Express 5 transmet déjà les promesses rejetées
 * à errorHandler ; l'enveloppe garde les routes explicites et homogènes.
 */
export const asyncRoute = fn => async (req, res, next) => fn(req, res, next)
