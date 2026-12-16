<template>
  <section class="page">
    <div v-if="active" class="resume" role="status">
      <span><strong>Session en cours</strong> · PIN <span class="mono">{{ active.pin }}</span></span>
      <router-link class="btn btn--accent" :to="{ name: 'live', params: { sessionId: active.sessionId } }">
        Reprendre <span class="arrow" aria-hidden="true">→</span>
      </router-link>
    </div>

    <div class="head">
      <div class="head__title">
        <span class="eyebrow">{{ pad(total) }} quiz · 01 session active max.</span>
        <h1 class="display h-xl">Mes quiz</h1>
      </div>
      <div class="head__actions">
        <label class="search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />
          </svg>
          <input v-model="search" placeholder="Rechercher" aria-label="Rechercher un quiz" />
        </label>
        <router-link class="btn btn--primary" :to="{ name: 'import' }">
          Importer un JSON <span class="arrow" aria-hidden="true">+</span>
        </router-link>
      </div>
    </div>

    <div class="table" role="table" aria-label="Mes quiz">
      <div class="row row--head" role="row">
        <span role="columnheader">N°</span>
        <span role="columnheader">Titre</span>
        <span role="columnheader">Questions</span>
        <span role="columnheader">Dernière session</span>
        <span role="columnheader"><span class="visually-hidden">Actions</span></span>
      </div>

      <p v-if="loading" class="empty muted">Chargement…</p>
      <div v-else-if="!items.length" class="empty">
        <p class="muted">{{ search ? 'Aucun quiz ne correspond.' : 'Aucun quiz pour l’instant.' }}</p>
        <router-link v-if="!search" class="link" :to="{ name: 'import' }">Importer un premier quiz</router-link>
      </div>

      <div v-for="(q, i) in items" :key="q.id" class="row" role="row">
        <span class="mono muted" role="cell">{{ pad(i + 1) }}</span>
        <span class="title" role="cell">
          {{ q.title }}
          <span v-if="q.multipleCount" class="tag mono">{{ q.multipleCount }} multiple{{ q.multipleCount > 1 ? 's' : '' }}</span>
        </span>
        <span class="mono" role="cell">{{ pad(q.questionCount) }}</span>
        <span class="muted small" role="cell">{{ lastLabel(q) }}</span>
        <span class="actions" role="cell">
          <router-link
            v-if="q.lastSession"
            class="btn btn--sm"
            :to="{ name: 'stats', params: { id: q.lastSession.id } }"
          >Stats</router-link>
          <button v-else class="btn btn--sm" type="button" disabled>Stats</button>
          <button class="btn btn--sm btn--accent" type="button" :disabled="launching === q.id" @click="launch(q)">
            Lancer <span aria-hidden="true">→</span>
          </button>
          <button class="btn btn--sm btn--icon" type="button" :aria-label="`Plus d'actions pour ${q.title}`">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" />
            </svg>
            <q-menu anchor="bottom right" self="top right" class="menu" square>
              <q-list dense>
                <q-item v-close-popup clickable @click="duplicate(q)"><q-item-section>Dupliquer</q-item-section></q-item>
                <q-item v-close-popup clickable :to="{ name: 'import', query: { replace: q.id } }">
                  <q-item-section>Réimporter un JSON</q-item-section>
                </q-item>
                <q-item v-close-popup clickable @click="exportJson(q)"><q-item-section>Exporter en JSON</q-item-section></q-item>
                <q-item v-close-popup clickable @click="archive(q)"><q-item-section class="danger">Archiver</q-item-section></q-item>
              </q-list>
            </q-menu>
          </button>
        </span>
      </div>
    </div>
  </section>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { api, download } from '@/api/http.js'

const $q = useQuasar()
const router = useRouter()
const items = ref([])
const total = ref(0)
const search = ref('')
const loading = ref(true)
const launching = ref(null)
const active = ref(null)

const pad = n => String(n).padStart(2, '0')
const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })

function lastLabel(q) {
  if (!q.lastSession) return 'Jamais joué'
  const n = q.lastSession.playerCount
  return `${dateFmt.format(new Date(q.lastSession.at))} · ${n} joueur${n > 1 ? 's' : ''}`
}

let timer
async function load() {
  loading.value = true
  try {
    const qs = search.value ? `?search=${encodeURIComponent(search.value)}` : ''
    const res = await api(`/quizzes${qs}`)
    items.value = res.items
    total.value = res.total
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  } finally {
    loading.value = false
  }
}
watch(search, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 250)
})

onMounted(async () => {
  load()
  try {
    active.value = (await api('/sessions/active')).session
  } catch {
    active.value = null
  }
})

async function launch(q) {
  // Écran de présentation en plein écran (doit être demandé pendant le clic).
  if ($q.fullscreen?.isCapable && !$q.fullscreen.isActive) $q.fullscreen.request().catch(() => {})
  launching.value = q.id
  try {
    const session = await api(`/quizzes/${q.id}/sessions`, { method: 'POST' })
    router.push({ name: 'live', params: { sessionId: session.sessionId } })
  } catch (e) {
    if (e.code === 'SESSION_ALREADY_ACTIVE' && e.details?.[0]) {
      $q.dialog({
        title: 'Session déjà en cours',
        message: 'Tu as déjà une session ouverte. La reprendre ?',
        cancel: 'Non',
        ok: 'Reprendre'
      }).onOk(() => router.push({ name: 'live', params: { sessionId: e.details[0].message } }))
    } else {
      if ($q.fullscreen?.isActive) $q.fullscreen.exit().catch(() => {})
      $q.notify({ type: 'negative', message: e.message })
    }
  } finally {
    launching.value = null
  }
}

async function duplicate(q) {
  try {
    await api(`/quizzes/${q.id}/duplicate`, { method: 'POST' })
    $q.notify({ message: `« ${q.title} » dupliqué.` })
    load()
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  }
}

function exportJson(q) {
  const name = q.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  download(`/quizzes/${q.id}/export`, `${name || 'quiz'}.json`).catch(e =>
    $q.notify({ type: 'negative', message: e.message })
  )
}

function archive(q) {
  $q.dialog({
    title: 'Archiver ce quiz ?',
    message: `« ${q.title} » disparaîtra de la liste. Ses statistiques restent consultables dans l’historique.`,
    cancel: 'Annuler',
    ok: 'Archiver'
  }).onOk(async () => {
    try {
      await api(`/quizzes/${q.id}`, { method: 'DELETE' })
      load()
    } catch (e) {
      $q.notify({ type: 'negative', message: e.message })
    }
  })
}
</script>

<style lang="scss" scoped>
.page {
  padding-top: 44px;
}
.resume {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  margin-bottom: 24px;
  border: 1.5px solid var(--ink);
  background: var(--surface);
}
.head {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 24px;
  padding-bottom: 28px;
}
.head__title {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.head__actions {
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  width: 260px;
  padding: 0 14px;
  border: 1.5px solid var(--ink);
  background: var(--surface);
  color: var(--muted);
  input {
    border: 0;
    outline: 0;
    background: transparent;
    font: 14px var(--font-body);
    width: 100%;
    color: var(--ink);
  }
}
.row {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr) 110px 240px 250px;
  align-items: center;
  min-height: 72px;
  border-bottom: 1px solid var(--rule);
  &--head {
    min-height: 0;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--ink);
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--muted);
  }
}
.title {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.3px;
  padding-right: 16px;
}
.tag {
  margin-left: 8px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0;
  color: var(--accent-ink);
  vertical-align: middle;
}
.small {
  font-size: 14px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.btn--sm {
  min-height: 40px;
  padding: 0 14px;
  font-size: 14px;
}
.btn--icon {
  padding: 0 10px;
  border-color: transparent;
}
.empty {
  padding: 32px 0;
}
.danger {
  color: var(--accent-ink);
}
@media (max-width: 900px) {
  .row {
    grid-template-columns: 40px minmax(0, 1fr) auto;
    row-gap: 6px;
    padding: 12px 0;
    > :nth-child(3),
    > :nth-child(4) {
      display: none;
    }
  }
  .row--head {
    display: none;
  }
  .actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}
</style>
