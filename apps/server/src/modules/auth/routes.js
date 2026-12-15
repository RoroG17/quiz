import { Router } from 'express'
import { z } from 'zod'
import { config } from '../../config.js'
import { asyncRoute, unauthenticated } from '../../lib/errors.js'
import { limiter } from '../../lib/rateLimit.js'
import { ACCESS_COOKIE, REFRESH_COOKIE, requireAuth } from './middleware.js'
import * as auth from './service.js'
import { signAccessToken, signSocketToken } from './tokens.js'

const registerSchema = z.object({
  email: z.string().trim().email('email invalide').max(254),
  password: z.string().min(8, '8 caractères minimum').max(128),
  displayName: z.string().trim().min(1, 'nom requis').max(60)
})
const loginSchema = z.object({
  email: z.string().trim().max(254),
  password: z.string().max(128)
})

const baseCookie = {
  httpOnly: true,
  secure: config.isProd,
  sameSite: 'lax'
}

function setSession(res, user, refreshToken) {
  res.cookie(ACCESS_COOKIE, signAccessToken(user), {
    ...baseCookie,
    path: '/',
    maxAge: config.accessTokenTtlSec * 1000
  })
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...baseCookie,
    path: '/api/v1/auth',
    maxAge: config.refreshTokenTtlSec * 1000
  })
}

function clearSession(res) {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie, path: '/' })
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie, path: '/api/v1/auth' })
}

export const authRouter = Router()

authRouter.post(
  '/register',
  limiter({ limit: 10 }),
  asyncRoute(async (req, res) => {
    const body = registerSchema.parse(req.body)
    const user = await auth.register(body)
    setSession(res, user, await auth.createRefreshToken(user.id))
    res.status(201).json({ user })
  })
)

authRouter.post(
  '/login',
  limiter({ limit: 5 }),
  asyncRoute(async (req, res) => {
    const body = loginSchema.parse(req.body)
    const user = await auth.login(body)
    setSession(res, user, await auth.createRefreshToken(user.id))
    res.json({ user })
  })
)

authRouter.post(
  '/refresh',
  limiter({ limit: 30 }),
  asyncRoute(async (req, res) => {
    const result = await auth.rotateRefreshToken(req.cookies?.[REFRESH_COOKIE])
    if (!result) {
      clearSession(res)
      throw unauthenticated()
    }
    setSession(res, result.user, result.refreshToken)
    res.json({ user: result.user })
  })
)

authRouter.post(
  '/logout',
  asyncRoute(async (req, res) => {
    await auth.revokeRefreshToken(req.cookies?.[REFRESH_COOKIE])
    clearSession(res)
    res.status(204).end()
  })
)

authRouter.get(
  '/me',
  requireAuth,
  asyncRoute(async (req, res) => {
    const user = await auth.getUser(req.user.id)
    if (!user) throw unauthenticated()
    res.json({ user })
  })
)

authRouter.get('/socket-token', requireAuth, (req, res) => {
  res.json({ token: signSocketToken(req.user.id), expiresIn: config.socketTokenTtlSec })
})

authRouter.delete(
  '/me',
  requireAuth,
  asyncRoute(async (req, res) => {
    await auth.deleteAccount(req.user.id)
    clearSession(res)
    res.status(204).end()
  })
)
