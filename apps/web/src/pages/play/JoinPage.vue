<template>
  <div class="join">
    <span class="wordmark">quiz<span>.</span></span>

    <form class="join__form" novalidate @submit.prevent="submit">
      <div class="join__title">
        <span class="eyebrow" :class="{ ok: found }">{{ statusLine }}</span>
        <h1 class="display join__h">{{ found ? 'Comment on t’appelle ?' : 'Rejoindre une partie' }}</h1>
      </div>

      <div class="field field--code">
        <label for="pin">Code</label>
        <input
          id="pin"
          v-model="pin"
          inputmode="numeric"
          autocomplete="off"
          maxlength="7"
          placeholder="000 000"
          @input="onPinInput"
        />
      </div>

      <div v-if="found" class="field field--underline">
        <label for="nick">Pseudo</label>
        <input id="nick" ref="nickInput" v-model="nickname" :maxlength="LIMITS.NICKNAME_MAX" autocomplete="nickname" />
        <span v-if="nickError" class="error" role="alert">{{ nickError }}</span>
        <span v-else class="hint">{{ LIMITS.NICKNAME_MIN }} à {{ LIMITS.NICKNAME_MAX }} caractères · lettres, chiffres, espace, - et _</span>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <button class="btn btn--primary btn--lg btn--block" type="submit" :disabled="loading || !canSubmit">
        {{ found ? 'Entrer' : 'Continuer' }} <span class="arrow" aria-hidden="true">→</span>
      </button>
    </form>

    <p class="join__legal">
      Ton pseudo et tes réponses sont visibles par l’animateur et conservés 12 mois pour les statistiques du quiz.
      <router-link :to="{ name: 'privacy' }">Données personnelles</router-link>
    </p>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LIMITS, nicknameError, normalizeNickname } from '@quiz/shared'
import { api } from '@/api/http.js'
import { usePlayerStore } from '@/stores/player.js'

const route = useRoute()
const router = useRouter()
const player = usePlayerStore()

const pin = ref('')
const nickname = ref('')
const found = ref(null)
const error = ref('')
const nickError = ref('')
const loading = ref(false)
const nickInput = ref(null)

const digits = computed(() => pin.value.replace(/\D/g, ''))
const canSubmit = computed(() => (found.value ? nickname.value.trim().length > 0 : digits.value.length === 6))
const statusLine = computed(() => (found.value ? `Partie trouvée — ${found.value.title}` : 'Entre le code affiché à l’écran'))

function onPinInput() {
  const d = digits.value.slice(0, 6)
  pin.value = d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d
  if (found.value && d !== found.value.pin) found.value = null
  if (d.length === 6 && !found.value) lookup()
}

async function lookup() {
  error.value = ''
  loading.value = true
  try {
    found.value = await api(`/sessions/${digits.value}/public`)
    if (found.value.locked) {
      error.value = 'La partie est verrouillée par l’animateur.'
    }
    await nextTick()
    nickInput.value?.focus()
  } catch (e) {
    found.value = null
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!found.value) return lookup()
  error.value = ''
  const nick = normalizeNickname(nickname.value)
  nickError.value = nicknameError(nick) ?? ''
  if (nickError.value) return
  loading.value = true
  try {
    await player.join(digits.value, nick)
    router.replace({ name: 'play', params: { pin: digits.value } })
  } catch (e) {
    if (e.code === 'NICKNAME_TAKEN' || e.code === 'NICKNAME_INVALID') nickError.value = e.message
    else error.value = e.message
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  const q = typeof route.query.pin === 'string' ? route.query.pin.replace(/\D/g, '').slice(0, 6) : ''
  // Déjà dans cette partie (rechargement) : on reprend directement.
  if (player.hasSavedSession(q || undefined)) {
    try {
      await player.rejoin()
      return router.replace({ name: 'play', params: { pin: player.pin } })
    } catch {
      /* jeton expiré : on repasse par le formulaire */
    }
  }
  if (q) {
    pin.value = q
    onPinInput()
  }
})
</script>

<style lang="scss" scoped>
.join {
  min-height: 100vh;
  max-width: 480px;
  margin: 0 auto;
  padding: 52px 24px 32px;
  display: flex;
  flex-direction: column;
  gap: 26px;
}
.join__form {
  display: flex;
  flex-direction: column;
  gap: 26px;
  padding-top: 24px;
}
.join__title {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.join__h {
  font-size: 44px;
  letter-spacing: -1.5px;
}
.eyebrow.ok {
  color: var(--ink);
}
.field--code input {
  border: 0;
  border-bottom: 1.5px solid var(--rule);
  background: transparent;
  padding: 0;
  height: 52px;
  font-family: var(--font-mono);
  font-size: 22px;
  font-weight: 500;
  letter-spacing: 2px;
}
.error {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--accent-ink);
}
.join__legal {
  margin: auto 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
</style>
