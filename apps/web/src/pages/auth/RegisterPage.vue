<template>
  <AuthShell eyebrow="Espace animateur" title="Créer un compte">
    <form class="form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="name">Nom affiché</label>
        <input id="name" v-model.trim="displayName" autocomplete="name" maxlength="60" required />
        <span v-if="fieldErrors.displayName" class="error">{{ fieldErrors.displayName }}</span>
      </div>
      <div class="field">
        <label for="email">Email</label>
        <input id="email" v-model.trim="email" type="email" autocomplete="email" required />
        <span v-if="fieldErrors.email" class="error">{{ fieldErrors.email }}</span>
      </div>
      <div class="field">
        <label for="password">Mot de passe</label>
        <input id="password" v-model="password" type="password" autocomplete="new-password" minlength="8" required />
        <span class="hint">8 caractères minimum</span>
        <span v-if="fieldErrors.password" class="error">{{ fieldErrors.password }}</span>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button class="btn btn--primary btn--lg btn--block" type="submit" :disabled="loading">
        {{ loading ? 'Création…' : 'Créer mon compte' }} <span class="arrow" aria-hidden="true">→</span>
      </button>
      <p class="muted small">
        Déjà inscrit ? <router-link :to="{ name: 'login', query: $route.query }">Se connecter</router-link>
      </p>
    </form>
  </AuthShell>
</template>

<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth.js'
import AuthShell from './AuthShell.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const displayName = ref('')
const email = ref('')
const password = ref('')
const error = ref('')
const fieldErrors = reactive({})
const loading = ref(false)

async function submit() {
  error.value = ''
  Object.keys(fieldErrors).forEach(k => delete fieldErrors[k])
  loading.value = true
  try {
    await auth.register({ displayName: displayName.value, email: email.value, password: password.value })
    router.replace(typeof route.query.next === 'string' ? route.query.next : { name: 'quizzes' })
  } catch (e) {
    for (const d of e.details ?? []) fieldErrors[d.path] = d.message
    error.value = e.details?.length ? '' : e.message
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
