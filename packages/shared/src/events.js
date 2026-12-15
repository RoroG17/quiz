import { z } from 'zod'

/**
 * Noms des événements Socket.io (spec technique, section 7).
 * Importés par le serveur et par le front pour éviter les fautes de frappe.
 */
export const C2S = Object.freeze({
  HOST_JOIN: 'host:join',
  HOST_START: 'host:start',
  HOST_CLOSE: 'host:close',
  HOST_LEADERBOARD: 'host:leaderboard',
  HOST_NEXT: 'host:next',
  HOST_KICK: 'host:kick',
  HOST_LOCK: 'host:lock',
  HOST_END: 'host:end',
  PLAYER_JOIN: 'player:join',
  PLAYER_REJOIN: 'player:rejoin',
  PLAYER_ANSWER: 'player:answer'
})

export const S2C = Object.freeze({
  SESSION_STATE: 'session:state',
  LOBBY_UPDATE: 'lobby:update',
  QUESTION_SHOW: 'question:show',
  QUESTION_PROGRESS: 'question:progress',
  QUESTION_REVEAL: 'question:reveal',
  PLAYER_RESULT: 'player:result',
  LEADERBOARD_SHOW: 'leaderboard:show',
  PLAYER_RANK: 'player:rank',
  SESSION_FINISHED: 'session:finished',
  PLAYER_FINAL: 'player:final',
  PLAYER_KICKED: 'player:kicked',
  SESSION_CANCELLED: 'session:cancelled'
})

const uuid = z.string().uuid()
const pin = z
  .string()
  .transform(s => s.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/))

/** Schémas des payloads client → serveur, validés à chaque réception. */
export const payloadSchemas = {
  [C2S.HOST_JOIN]: z.object({ sessionId: uuid }),
  [C2S.HOST_START]: z.object({}).passthrough(),
  [C2S.HOST_CLOSE]: z.object({}).passthrough(),
  [C2S.HOST_LEADERBOARD]: z.object({}).passthrough(),
  [C2S.HOST_NEXT]: z.object({}).passthrough(),
  [C2S.HOST_KICK]: z.object({ playerId: uuid }),
  [C2S.HOST_LOCK]: z.object({ locked: z.boolean() }),
  [C2S.HOST_END]: z.object({}).passthrough(),
  [C2S.PLAYER_JOIN]: z.object({ pin, nickname: z.string().max(60) }),
  [C2S.PLAYER_REJOIN]: z.object({ pin, reconnectToken: z.string().min(20).max(200) }),
  [C2S.PLAYER_ANSWER]: z.object({
    questionId: uuid,
    choiceIndexes: z.array(z.number().int()).min(1).max(4)
  })
}
