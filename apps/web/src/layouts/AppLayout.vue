<template>
  <div class="theme-paper app">
    <header class="container app__header">
      <AppWordmark />
      <nav class="app__nav" aria-label="Navigation principale">
        <router-link :to="{ name: 'quizzes' }" exact-active-class="is-active">Mes quiz</router-link>
        <router-link :to="{ name: 'history' }" active-class="is-active">Historique</router-link>
      </nav>
      <div class="app__user">
        <span class="mono muted">{{ auth.user?.email }}</span>
        <button type="button" class="link" @click="logout">Se déconnecter</button>
      </div>
    </header>
    <main class="container app__main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import AppWordmark from '@/components/AppWordmark.vue'
import { useAuthStore } from '@/stores/auth.js'

const auth = useAuthStore()
const router = useRouter()

async function logout() {
  await auth.logout()
  router.push({ name: 'login' })
}
</script>

<style lang="scss" scoped>
.app {
  min-height: 100vh;
}
.app__header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 40px;
  min-height: 72px;
  border-bottom: 1.5px solid var(--ink);
  padding-top: 12px;
  padding-bottom: 12px;
}
.app__nav {
  display: flex;
  gap: 28px;
  font-size: 14px;
  font-weight: 500;
  a {
    color: var(--muted);
    text-decoration: none;
    &.is-active {
      color: var(--ink);
      text-decoration: underline;
      text-underline-offset: 6px;
      text-decoration-thickness: 2px;
    }
  }
}
.app__user {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 13px;
}
.app__main {
  padding-bottom: 64px;
}
@media (max-width: 640px) {
  .app__user .mono {
    display: none;
  }
}
</style>
