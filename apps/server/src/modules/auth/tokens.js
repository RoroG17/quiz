import jwt from 'jsonwebtoken'
import { config } from '../../config.js'

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, name: user.displayName, typ: 'access' }, config.jwtSecret, {
    expiresIn: config.accessTokenTtlSec
  })
}

/** Jeton court (60 s) que l'hôte passe au handshake Socket.io. */
export function signSocketToken(userId) {
  return jwt.sign({ sub: userId, typ: 'socket' }, config.jwtSecret, {
    expiresIn: config.socketTokenTtlSec
  })
}

/** Renvoie le payload ou null si le jeton est invalide, expiré ou du mauvais type. */
export function verifyToken(token, typ) {
  if (!token) return null
  try {
    const payload = jwt.verify(token, config.jwtSecret)
    return payload.typ === typ ? payload : null
  } catch {
    return null
  }
}
