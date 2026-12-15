import { defineStore } from 'pinia'
import { C2S, S2C } from '@quiz/shared'
import { clockOffset, createSocket, request } from '@/api/socket.js'
import { useAuthStore } from './auth.js'

/** État d'une partie côté présentateur (écran projeté). */
export const useHostLiveStore = defineStore('hostLive', {
  state: () => ({
    sessionId: null,
    pin: null,
    joinUrl: null,
    title: '',
    questionCount: 0,
    status: null,
    index: -1,
    connected: false,
    error: null,
    lobby: { players: [], count: 0, locked: false },
    question: null,
    progress: { answered: 0, expected: 0 },
    reveal: null,
    leaderboard: null,
    final: null,
    offset: 0
  }),

  actions: {
    async connect(sessionId) {
      this.disconnect()
      this.$reset()
      this.sessionId = sessionId
      const auth = useAuthStore()
      const socket = createSocket({ getToken: () => auth.socketToken() })
      this._socket = socket

      socket.on('connect', async () => {
        this.connected = true
        try {
          const res = await request(socket, C2S.HOST_JOIN, { sessionId })
          this.joinUrl = res.joinUrl
          this.applySnapshot(res.state)
          this.error = null
        } catch (err) {
          this.error = err
        }
      })
      socket.on('disconnect', () => (this.connected = false))
      socket.on(S2C.LOBBY_UPDATE, lobby => (this.lobby = lobby))
      socket.on(S2C.QUESTION_SHOW, q => {
        this.status = 'QUESTION'
        this.index = q.index
        this.question = q
        this.offset = clockOffset(q.serverNow)
        this.reveal = null
      })
      socket.on(S2C.QUESTION_PROGRESS, p => (this.progress = p))
      socket.on(S2C.QUESTION_REVEAL, r => {
        this.status = 'REVEAL'
        this.reveal = r
      })
      socket.on(S2C.LEADERBOARD_SHOW, l => {
        this.status = 'LEADERBOARD'
        this.leaderboard = l
      })
      socket.on(S2C.SESSION_FINISHED, f => {
        this.status = 'FINISHED'
        this.final = f
      })
      socket.on(S2C.SESSION_CANCELLED, () => (this.status = 'CANCELLED'))
      socket.connect()
    },

    applySnapshot(s) {
      this.pin = s.pin
      this.title = s.title
      this.questionCount = s.questionCount
      this.status = s.status
      this.index = s.index
      this.lobby = s.lobby
      this.offset = clockOffset(s.serverNow)
      if (s.progress) this.progress = s.progress
      if (s.status === 'QUESTION') this.question = s.question
      if (s.status === 'REVEAL' || s.status === 'LEADERBOARD') {
        // Après un rechargement : on revient sur la révélation de la question courante.
        this.status = 'REVEAL'
        this.reveal = {
          ...s.question,
          distribution: s.question.choices.map(() => 0),
          correctCount: null,
          answeredCount: null,
          playerCount: s.playerCount,
          isLast: s.index === s.questionCount - 1
        }
      }
    },

    send(event, payload) {
      return request(this._socket, event, payload)
    },
    start() {
      return this.send(C2S.HOST_START)
    },
    close() {
      return this.send(C2S.HOST_CLOSE)
    },
    showLeaderboard() {
      return this.send(C2S.HOST_LEADERBOARD)
    },
    next() {
      return this.send(C2S.HOST_NEXT)
    },
    kick(playerId) {
      return this.send(C2S.HOST_KICK, { playerId })
    },
    setLocked(locked) {
      return this.send(C2S.HOST_LOCK, { locked })
    },
    end() {
      return this.send(C2S.HOST_END)
    },

    disconnect() {
      this._socket?.removeAllListeners()
      this._socket?.disconnect()
      this._socket = null
    }
  }
})
