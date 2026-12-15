<template>
  <section class="page">
    <div class="head">
      <span class="eyebrow">Sessions terminées</span>
      <h1 class="display h-xl">Historique</h1>
    </div>
    <div class="row row--head">
      <span>Date</span><span>Quiz</span><span>Joueurs</span><span>Durée</span><span />
    </div>
    <p v-if="loading" class="muted empty">Chargement…</p>
    <p v-else-if="!sessions.length" class="muted empty">Aucune session terminée pour l’instant.</p>
    <div v-for="s in sessions" :key="s.id" class="row">
      <span class="mono">{{ fmt(s.startedAt) }}</span>
      <span class="title">{{ s.quizTitle }}</span>
      <span class="mono">{{ s.playerCount }}</span>
      <span class="mono muted">{{ duration(s) }}</span>
      <span class="right">
        <router-link class="btn btn--sm" :to="{ name: 'stats', params: { id: s.id } }">Stats →</router-link>
      </span>
    </div>
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { api } from '@/api/http.js'

const sessions = ref([])
const loading = ref(true)

const fmt = d =>
  d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
const duration = s =>
  s.startedAt && s.endedAt ? `${Math.max(1, Math.round((new Date(s.endedAt) - new Date(s.startedAt)) / 60000))} min` : '—'

onMounted(async () => {
  try {
    sessions.value = (await api('/sessions')).sessions
  } finally {
    loading.value = false
  }
})
</script>

<style lang="scss" scoped>
.page {
  padding-top: 44px;
}
.head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 28px;
}
.row {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr) 100px 100px 120px;
  align-items: center;
  min-height: 64px;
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
  font-weight: 700;
  font-size: 20px;
}
.right {
  text-align: right;
}
.btn--sm {
  min-height: 40px;
  padding: 0 14px;
  font-size: 14px;
}
.empty {
  padding: 24px 0;
}
@media (max-width: 760px) {
  .row {
    grid-template-columns: 1fr auto;
    padding: 10px 0;
    > :nth-child(3),
    > :nth-child(4) {
      display: none;
    }
  }
  .row--head {
    display: none;
  }
}
</style>
