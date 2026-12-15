import { LIMITS } from './constants.js'

/** Lettres (accents compris), chiffres, espaces, tiret et tiret bas. */
const ALLOWED = /^[\p{L}\p{N} _-]+$/u

/**
 * Liste courte de mots refusés dans les pseudos. Le présentateur peut toujours
 * exclure un joueur ; cette liste ne bloque que les cas évidents.
 */
const BANNED = [
  'connard',
  'connasse',
  'salope',
  'pute',
  'encule',
  'enculé',
  'nique',
  'batard',
  'bâtard',
  'nazi',
  'hitler',
  'fuck',
  'bitch'
]

/** Nettoie un pseudo : espaces superflus retirés. */
export function normalizeNickname(raw) {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Vérifie un pseudo déjà normalisé.
 * Renvoie null s'il est valide, sinon un message d'erreur.
 */
export function nicknameError(nickname) {
  if (nickname.length < LIMITS.NICKNAME_MIN) {
    return `${LIMITS.NICKNAME_MIN} caractères minimum`
  }
  if (nickname.length > LIMITS.NICKNAME_MAX) {
    return `${LIMITS.NICKNAME_MAX} caractères maximum`
  }
  if (!ALLOWED.test(nickname)) {
    return 'Lettres, chiffres, espaces, - et _ uniquement'
  }
  const flat = nickname
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\s_-]/g, '')
  if (BANNED.some(w => flat.includes(w.normalize('NFD').replace(/[̀-ͯ]/g, '')))) {
    return 'Ce pseudo n’est pas autorisé'
  }
  return null
}
