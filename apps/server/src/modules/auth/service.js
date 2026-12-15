import argon2 from 'argon2'
import { and, eq, gt, isNull } from 'drizzle-orm'
import { ERROR_CODES } from '@quiz/shared'
import { config } from '../../config.js'
import { db } from '../../db/client.js'
import { refreshTokens, users } from '../../db/schema.js'
import { AppError } from '../../lib/errors.js'
import { newToken, sha256 } from '../../lib/crypto.js'

const publicUser = u => ({ id: u.id, email: u.email, displayName: u.displayName })

export async function register({ email, password, displayName }) {
  const normalized = email.trim().toLowerCase()
  const existing = await db.query.users.findFirst({ where: eq(users.email, normalized) })
  if (existing) throw new AppError(ERROR_CODES.EMAIL_TAKEN, 409)
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
  const [user] = await db
    .insert(users)
    .values({ email: normalized, passwordHash, displayName: displayName.trim() })
    .returning()
  return publicUser(user)
}

export async function login({ email, password }) {
  const user = await db.query.users.findFirst({
    where: eq(users.email, email.trim().toLowerCase())
  })
  const ok = user ? await argon2.verify(user.passwordHash, password) : false
  if (!ok) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Email ou mot de passe incorrect.')
  }
  return publicUser(user)
}

export async function getUser(id) {
  const user = await db.query.users.findFirst({ where: eq(users.id, id) })
  return user ? publicUser(user) : null
}

export async function createRefreshToken(userId) {
  const { token, hash } = newToken()
  await db.insert(refreshTokens).values({
    userId,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + config.refreshTokenTtlSec * 1000)
  })
  return token
}

/** Échange un refresh token valide contre un nouveau (rotation). */
export async function rotateRefreshToken(token) {
  if (!token) return null
  const hash = sha256(token)
  const [row] = await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(refreshTokens.tokenHash, hash),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, new Date())
      )
    )
    .returning()
  if (!row) return null
  const user = await getUser(row.userId)
  if (!user) return null
  return { user, refreshToken: await createRefreshToken(user.id) }
}

export async function revokeRefreshToken(token) {
  if (!token) return
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(eq(refreshTokens.tokenHash, sha256(token)))
}

export async function deleteAccount(userId) {
  await db.delete(users).where(eq(users.id, userId))
}
