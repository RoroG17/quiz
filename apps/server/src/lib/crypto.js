import { createHash, randomBytes, randomInt } from 'node:crypto'

/** Jeton aléatoire (base64url) et son empreinte SHA-256 stockée en base. */
export function newToken(bytes = 32) {
  const token = randomBytes(bytes).toString('base64url')
  return { token, hash: sha256(token) }
}

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

/** PIN à 6 chiffres. */
export function randomPin() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}
