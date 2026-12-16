/** Configuration lue dans les variables d'environnement (voir .env.example). */
const env = process.env

const isProd = env.NODE_ENV === 'production'
const isTest = env.NODE_ENV === 'test' || env.VITEST === 'true'

function required(name, fallback) {
  const value = env[name] ?? (isProd ? undefined : fallback)
  if (value === undefined || value === '') {
    throw new Error(`Variable d'environnement manquante : ${name}`)
  }
  return value
}

export const config = Object.freeze({
  isProd,
  isTest,
  // alwaysdata fournit l'adresse d'écoute via IP/HOST et PORT (affichés sous « Commande »).
  port: Number(env.PORT ?? env.ALWAYSDATA_HTTPD_PORT ?? 3000),
  host: env.IP ?? env.HOST ?? env.ALWAYSDATA_HTTPD_IP ?? (isProd ? '::' : '0.0.0.0'),
  databaseUrl: required(
    'DATABASE_URL',
    isTest
      ? 'postgres://quiz:quiz@localhost:5432/quiz_test'
      : 'postgres://quiz:quiz@localhost:5432/quiz'
  ),
  jwtSecret: required('JWT_SECRET', 'dev-secret-a-changer-en-production'),
  /** URL publique du front (utilisée dans le QR code). */
  publicAppUrl: (env.PUBLIC_APP_URL ?? 'http://localhost:9000').replace(/\/$/, ''),
  /** Origines autorisées (CORS + Socket.io), séparées par des virgules. */
  corsOrigins: (env.CORS_ORIGIN ?? 'http://localhost:9000')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),
  /** Le front utilise le routeur en mode hash : /#/join?pin=… */
  joinPath: env.JOIN_PATH ?? '/#/join',
  /**
   * Préfixe d'URL quand le serveur partage l'adresse d'un autre site
   * (ex. BASE_PATH=/quiz pour COMPTE.alwaysdata.net/quiz). Vide par défaut.
   */
  basePath: (env.BASE_PATH ?? '').replace(/\/+$/, '').replace(/^(?=[^/])/, '/'),
  logLevel: env.LOG_LEVEL ?? (isTest ? 'silent' : 'info'),
  accessTokenTtlSec: 15 * 60,
  refreshTokenTtlSec: 7 * 24 * 3600,
  socketTokenTtlSec: 60,
  /** Une session inactive depuis plus longtemps est annulée. */
  staleSessionMs: 2 * 3600 * 1000,
  /**
   * Durée de la pop-up « plusieurs réponses » avant une question multiple (ms).
   * Non définie = valeur par défaut LIMITS.MULTI_INTRO_MS ; désactivée en test.
   */
  multiIntroMs: env.MULTI_INTRO_MS !== undefined ? Number(env.MULTI_INTRO_MS) : isTest ? 0 : undefined,
  /** Durée de conservation des pseudos avant anonymisation. */
  retentionDays: Number(env.RETENTION_DAYS ?? 365)
})
