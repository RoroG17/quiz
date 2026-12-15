import { Server } from 'socket.io'
import { and, eq } from 'drizzle-orm'
import {
  C2S,
  ERROR_CODES,
  ERROR_MESSAGES,
  nicknameError,
  normalizeNickname,
  payloadSchemas
} from '@quiz/shared'
import { config } from '../config.js'
import { db } from '../db/client.js'
import { players } from '../db/schema.js'
import { newToken, sha256 } from '../lib/crypto.js'
import { logger } from '../lib/logger.js'
import { verifyToken } from '../modules/auth/tokens.js'
import { joinUrlFor } from '../modules/session/service.js'
import { GameError } from './Game.js'
import { GameRegistry } from './registry.js'

const roomOf = id => `session:${id}`
const hostRoomOf = id => `session:${id}:host`
const playerRoomOf = id => `player:${id}`

/** Erreur renvoyée dans l'accusé de réception d'un événement. */
const fail = (code, message) => ({ ok: false, code, message: message ?? ERROR_MESSAGES[code] ?? code })

/** 20 événements par seconde et par connexion (spec, section 11). */
function makeBucket(capacity = 20, refillPerSec = 20) {
  let tokens = capacity
  let last = Date.now()
  return () => {
    const now = Date.now()
    tokens = Math.min(capacity, tokens + ((now - last) / 1000) * refillPerSec)
    last = now
    if (tokens < 1) return false
    tokens -= 1
    return true
  }
}

export function createGateway(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.corsOrigins, credentials: true },
    pingInterval: 25_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 16 * 1024,
    connectionStateRecovery: { maxDisconnectionDuration: 0 }
  })

  const registry = new GameRegistry({
    makeOutput: sessionId => ({
      room: (event, data) => io.to(roomOf(sessionId)).emit(event, data),
      host: (event, data) => io.to(hostRoomOf(sessionId)).emit(event, data),
      player: (playerId, event, data) => io.to(playerRoomOf(playerId)).emit(event, data)
    })
  })

  // Authentification facultative : seul l'hôte présente un jeton (GET /auth/socket-token).
  io.use((socket, next) => {
    const payload = verifyToken(socket.handshake.auth?.token, 'socket')
    socket.data.userId = payload?.sub ?? null
    next()
  })

  io.on('connection', socket => {
    const allow = makeBucket()

    /** Enregistre un gestionnaire validé, limité et protégé. */
    const on = (event, handler) => {
      socket.on(event, async (raw, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {}
        if (!allow()) return reply(fail(ERROR_CODES.RATE_LIMITED))
        const parsed = payloadSchemas[event].safeParse(raw ?? {})
        if (!parsed.success) {
          logger.warn({ event, socket: socket.id }, 'Payload socket invalide ignoré')
          return reply(fail(ERROR_CODES.VALIDATION_ERROR))
        }
        try {
          reply({ ok: true, ...(await handler(parsed.data)) })
        } catch (err) {
          if (err instanceof GameError) return reply(fail(err.code, err.message !== err.code ? err.message : undefined))
          logger.error({ err, event }, 'Erreur Socket.io')
          reply(fail(ERROR_CODES.INTERNAL))
        }
      })
    }

    const hostGame = () => {
      const id = socket.data.hostOf
      const game = id ? registry.get(id) : null
      if (!game) throw new GameError(ERROR_CODES.SESSION_NOT_FOUND)
      return game
    }

    const playerGame = () => {
      const game = socket.data.sessionId ? registry.get(socket.data.sessionId) : null
      if (!game || !socket.data.playerId) throw new GameError(ERROR_CODES.SESSION_NOT_FOUND)
      return game
    }

    const attachPlayer = (game, playerId) => {
      if (socket.data.playerId && socket.data.sessionId) {
        registry.get(socket.data.sessionId)?.disconnect(socket.data.playerId)
      }
      socket.data.playerId = playerId
      socket.data.sessionId = game.id
      socket.join([roomOf(game.id), playerRoomOf(playerId)])
      game.connect(playerId)
    }

    // ───────────── Présentateur ─────────────

    on(C2S.HOST_JOIN, async ({ sessionId }) => {
      if (!socket.data.userId) throw new GameError(ERROR_CODES.UNAUTHENTICATED)
      const game = await registry.load(sessionId)
      if (!game) throw new GameError(ERROR_CODES.SESSION_NOT_FOUND)
      if (game.hostId !== socket.data.userId) throw new GameError(ERROR_CODES.FORBIDDEN)
      socket.data.hostOf = game.id
      socket.join([roomOf(game.id), hostRoomOf(game.id)])
      return { state: game.hostSnapshot(), joinUrl: joinUrlFor(game.pin) }
    })

    on(C2S.HOST_START, async () => {
      await hostGame().start()
      return {}
    })

    on(C2S.HOST_CLOSE, async () => {
      const game = hostGame()
      game.assert('QUESTION')
      await game.close()
      return {}
    })

    on(C2S.HOST_LEADERBOARD, async () => {
      await hostGame().showLeaderboard()
      return {}
    })

    on(C2S.HOST_NEXT, async () => {
      await hostGame().next()
      return {}
    })

    on(C2S.HOST_KICK, async ({ playerId }) => {
      const game = hostGame()
      await game.kick(playerId)
      io.in(playerRoomOf(playerId)).socketsLeave(roomOf(game.id))
      return {}
    })

    on(C2S.HOST_LOCK, async ({ locked }) => {
      await hostGame().setLocked(locked)
      return {}
    })

    on(C2S.HOST_END, async () => {
      const game = hostGame()
      if (game.status === 'LOBBY' || game.index < 0) await game.cancel()
      else await game.finish()
      return {}
    })

    // ───────────── Joueurs ─────────────

    on(C2S.PLAYER_JOIN, async ({ pin, nickname: raw }) => {
      const nickname = normalizeNickname(raw)
      const invalid = nicknameError(nickname)
      if (invalid) throw new GameError(ERROR_CODES.NICKNAME_INVALID, invalid)
      const game = await registry.loadByPin(pin)
      if (!game) throw new GameError(ERROR_CODES.SESSION_NOT_FOUND)
      const blocked = game.canJoin()
      if (blocked) throw new GameError(blocked)
      const lower = nickname.toLowerCase()
      if ([...game.players.values()].some(p => p.nickname.toLowerCase() === lower)) {
        throw new GameError(ERROR_CODES.NICKNAME_TAKEN)
      }
      const { token, hash } = newToken()
      let row
      try {
        ;[row] = await db
          .insert(players)
          .values({ sessionId: game.id, nickname, reconnectTokenHash: hash })
          .returning()
      } catch (err) {
        if (err.code === '23505') throw new GameError(ERROR_CODES.NICKNAME_TAKEN)
        throw err
      }
      game.addPlayer(row)
      attachPlayer(game, row.id)
      return { playerId: row.id, reconnectToken: token, state: game.snapshotFor(row.id) }
    })

    on(C2S.PLAYER_REJOIN, async ({ pin, reconnectToken }) => {
      const game = await registry.loadByPin(pin)
      if (!game) throw new GameError(ERROR_CODES.SESSION_NOT_FOUND)
      const row = await db.query.players.findFirst({
        where: and(eq(players.sessionId, game.id), eq(players.reconnectTokenHash, sha256(reconnectToken)))
      })
      if (!row) throw new GameError(ERROR_CODES.SESSION_NOT_FOUND)
      if (row.kickedAt) throw new GameError(ERROR_CODES.FORBIDDEN, 'Tu as été exclu de cette partie.')
      if (!game.players.has(row.id)) game.addPlayer({ ...row, eligibleFrom: 0 })
      attachPlayer(game, row.id)
      return { playerId: row.id, state: game.snapshotFor(row.id) }
    })

    on(C2S.PLAYER_ANSWER, async ({ questionId, choiceIndexes }) => {
      const game = playerGame()
      return game.answer(socket.data.playerId, questionId, choiceIndexes)
    })

    socket.on('disconnect', () => {
      if (socket.data.playerId && socket.data.sessionId) {
        registry.get(socket.data.sessionId)?.disconnect(socket.data.playerId)
      }
    })
  })

  return { io, registry }
}
