import { defineStore } from 'pinia'
import { api } from '@/api/http.js'

export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, checked: false }),
  getters: {
    isAuthenticated: s => Boolean(s.user)
  },
  actions: {
    async fetchMe() {
      try {
        const { user } = await api('/auth/me')
        this.user = user
      } catch {
        this.user = null
      } finally {
        this.checked = true
      }
      return this.user
    },
    async login(email, password) {
      const { user } = await api('/auth/login', { method: 'POST', body: { email, password } })
      this.user = user
    },
    async register(payload) {
      const { user } = await api('/auth/register', { method: 'POST', body: payload })
      this.user = user
    },
    async logout() {
      await api('/auth/logout', { method: 'POST' }).catch(() => {})
      this.user = null
    },
    async socketToken() {
      const { token } = await api('/auth/socket-token')
      return token
    }
  }
})
