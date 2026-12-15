import { defineRouter } from '#q-app'
import { createMemoryHistory, createRouter, createWebHashHistory, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import routes from './routes.js'

export default defineRouter(({ store }) => {
  const createHistory = import.meta.env.QUASAR_SERVER
    ? createMemoryHistory
    : import.meta.env.QUASAR_VUE_ROUTER_MODE === 'history'
      ? createWebHistory
      : createWebHashHistory

  const Router = createRouter({
    scrollBehavior: () => ({ left: 0, top: 0 }),
    routes,
    history: createHistory(import.meta.env.QUASAR_VUE_ROUTER_BASE)
  })

  // Espace présentateur : connexion obligatoire.
  Router.beforeEach(async to => {
    if (!to.matched.some(r => r.meta.requiresAuth)) return true
    const auth = useAuthStore(store)
    if (!auth.checked) await auth.fetchMe()
    if (!auth.isAuthenticated) return { name: 'login', query: { next: to.fullPath } }
    return true
  })

  return Router
})
