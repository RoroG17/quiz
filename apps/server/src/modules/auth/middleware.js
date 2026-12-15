import { unauthenticated } from '../../lib/errors.js'
import { verifyToken } from './tokens.js'

export const ACCESS_COOKIE = 'quiz_access'
export const REFRESH_COOKIE = 'quiz_refresh'

/** Exige un jeton d'accès valide ; expose req.user = { id, name }. */
export function requireAuth(req, res, next) {
  const payload = verifyToken(req.cookies?.[ACCESS_COOKIE], 'access')
  if (!payload) return next(unauthenticated())
  req.user = { id: payload.sub, name: payload.name }
  next()
}
