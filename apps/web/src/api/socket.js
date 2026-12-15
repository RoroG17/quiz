import { io } from 'socket.io-client'
import { ERROR_MESSAGES } from '@quiz/shared'

/** URL du serveur temps réel : alwaysdata en production, même origine en dev. */
const SOCKET_URL = import.meta.env.SOCKET_URL || undefined

/**
 * Crée un client Socket.io. `getToken` (hôte uniquement) est appelé à chaque
 * (re)connexion pour obtenir un jeton frais de 60 s.
 */
export function createSocket({ getToken } = {}) {
  return io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
    withCredentials: true,
    autoConnect: false,
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
    auth: async cb => {
      let token = null
      try {
        token = getToken ? await getToken() : null
      } catch {
        token = null
      }
      cb(token ? { token } : {})
    }
  })
}

/** Émet un événement et attend l'accusé ; rejette avec { code, message } en cas d'échec. */
export function request(socket, event, payload = {}, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(event, payload, (err, res) => {
      if (err) return reject({ code: 'TIMEOUT', message: 'Le serveur ne répond pas.' })
      if (!res?.ok) {
        return reject({
          code: res?.code ?? 'INTERNAL',
          message: res?.message ?? ERROR_MESSAGES[res?.code] ?? 'Erreur inattendue.'
        })
      }
      resolve(res)
    })
  })
}

/** Décalage entre l'horloge du serveur et celle de l'appareil. */
export function clockOffset(serverNow) {
  return serverNow ? serverNow - Date.now() : 0
}
