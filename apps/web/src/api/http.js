import { ERROR_MESSAGES } from '@quiz/shared'

const BASE = '/api/v1'

/** Erreur API : code métier, message lisible, détails éventuels. */
export class ApiError extends Error {
  constructor(status, body) {
    const err = body?.error ?? {}
    super(err.message ?? ERROR_MESSAGES[err.code] ?? `Erreur ${status}`)
    this.status = status
    this.code = err.code ?? 'INTERNAL'
    this.details = err.details ?? []
  }
}

let refreshing = null

async function refresh() {
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(r => r.ok)
    .finally(() => setTimeout(() => (refreshing = null), 0))
  return refreshing
}

/**
 * Appel REST. Les cookies d'authentification sont envoyés automatiquement.
 * Sur 401, tente une fois de renouveler la session puis rejoue la requête.
 */
export async function api(path, { method = 'GET', body, raw = false, retry = true } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'include',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refresh()) return api(path, { method, body, raw, retry: false })
  }
  if (!res.ok) {
    let data = null
    try {
      data = await res.json()
    } catch {
      /* corps vide */
    }
    throw new ApiError(res.status, data)
  }
  if (raw) return res
  if (res.status === 204) return null
  return res.json()
}

/** Téléchargement d'un fichier (CSV, JSON) via un lien temporaire. */
export async function download(path, filename) {
  const res = await api(path, { raw: true })
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
