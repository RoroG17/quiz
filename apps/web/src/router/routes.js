const routes = [
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/host' },
      { path: 'host', name: 'quizzes', component: () => import('@/pages/host/QuizListPage.vue') },
      { path: 'host/quizzes/import', name: 'import', component: () => import('@/pages/host/ImportPage.vue') },
      { path: 'host/history', name: 'history', component: () => import('@/pages/host/HistoryPage.vue') },
      { path: 'host/sessions/:id/stats', name: 'stats', component: () => import('@/pages/host/StatsPage.vue') }
    ]
  },
  {
    path: '/host/live/:sessionId',
    name: 'live',
    meta: { requiresAuth: true },
    component: () => import('@/pages/host/LivePage.vue')
  },
  {
    path: '/',
    component: () => import('@/layouts/PlainLayout.vue'),
    children: [
      { path: 'login', name: 'login', component: () => import('@/pages/auth/LoginPage.vue') },
      { path: 'register', name: 'register', component: () => import('@/pages/auth/RegisterPage.vue') },
      { path: 'join', name: 'join', component: () => import('@/pages/play/JoinPage.vue') },
      { path: 'privacy', name: 'privacy', component: () => import('@/pages/PrivacyPage.vue') }
    ]
  },
  // Vue joueur chargée à part pour rester légère sur téléphone.
  { path: '/play/:pin', name: 'play', component: () => import('@/pages/play/PlayPage.vue') },

  { path: '/:catchAll(.*)*', component: () => import('@/pages/ErrorNotFound.vue') }
]

export default routes
