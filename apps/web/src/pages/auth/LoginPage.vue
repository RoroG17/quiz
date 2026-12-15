<template>
  <AuthShell eyebrow="Espace animateur" title="Connexion">
    <form class="form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="email">Email</label>
        <input id="email" v-model.trim="email" type="email" autocomplete="email" required />
      </div>
      <div class="field">
        <label for="password">Mot de passe</label>
        <input id="password" v-model="password" type="password" autocomplete="current-password" required />
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn btn--primary btn--lg btn--block" type="submit" :disabled="loading">
        {{ loading ? 'Connexion…' : 'Se connecter' }} <span class="arrow" aria-hidden="true">→</span>
      </button>
      <p class="muted small">
        Pas encore de compte ?
        <router-link :to="{ name: 'register', query: $route.query }">Créer un compte</router-link>
      </p>
      <p class="muted small">
        Vous voulez jouer ? <router-link :to="{ name: 'join' }">Rejoindre une partie</router-link>
      </p>
    </form>
  </AuthShell>
</template>

<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import AuthShell from './AuthShell.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    await auth.login(email.value, password.value)
    router.replace(typeof route.query.next === 'string' ? route.query.next : { name: 'quizzes' })
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 12px;
}
.error {
  margin: 0;
  color: var(--accent-ink);
  font-weight: 600;
  font-size: 14px;
}
.small {
  margin: 0;
  font-size: 14px;
}
</style>
