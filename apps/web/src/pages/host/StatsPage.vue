<template>
  <section class="page">
    <p v-if="loading" class="muted pad">Chargement…</p>
    <p v-else-if="error" class="pad" role="alert">{{ error }}</p>

    <template v-else-if="data">
      <div class="head">
        <div class="head__title">
          <span class="eyebrow">Session du {{ dateLine }} · PIN {{ data.session.pin }}</span>
          <h1 class="display h-l">{{ data.quiz.title }}</h1>
        </div>
        <div class="head__actions">
          <router-link class="btn" :to="{ name: 'history' }">Historique</router-link>
          <button class="btn btn--primary" type="button" @click="exportCsv">Exporter CSV ↓</button>
        </div>
      </div>

      <div class="kpis">
        <div v-for="k in kpis" :key="k.label" class="kpi">
          <span class="mono muted">{{ k.label }}</span>
          <span class="display kpi__value">{{ k.value }}</span>
        </div>
      </div>

      <div class="grid">
        <section>
          <div class="section-head">
            <h2 class="h-m">Taux de réussite par question</h2>
            <span class="mono muted small">orange : sous 30 % ou au-dessus de 90 %</span>
          </div>
          <div v-for="q in data.questions" :key="q.id" class="qrow">
            <button type="button" class="qrow__line" :aria-expanded="open === q.id" @click="open = open === q.id ? null : q.id">
              <span class="mono muted">{{ pad(q.position + 1) }}</span>
              <span class="qrow__text">
                {{ q.text }}<span v-if="q.multiple" class="mono tag"> multiple</span>
              </span>
              <span class="track"><span class="track__fill" :class="{ 'track__fill--flag': flag(q) }" :style="{ width: `${q.successRate ?? 0}%` }" /></span>
              <span class="mono strong right">{{ q.successRate ?? '—' }}{{ q.successRate !== null ? '%' : '' }}</span>
              <span class="mono muted right">{{ q.avgMs ? `${(q.avgMs / 1000).toFixed(1).replace('.', ',')} s` : '—' }}</span>
            </button>
            <div v-if="open === q.id" class="qrow__detail">
              <div v-for="c in q.choices" :key="c.letter" class="choice-stat" :class="{ ok: c.isCorrect }">
                <span class="mono">{{ c.letter }}</span>
                <span>{{ c.label }}</span>
                <span class="mono">{{ c.votes }} vote{{ c.votes > 1 ? 's' : '' }}</span>
              </div>
              <span class="mono muted small">{{ q.noAnswer }} sans réponse · {{ q.answers }} joueurs attendus</span>
            </div>
          </div>
        </section>

        <section>
          <h2 class="h-m section-head">Classement</h2>
          <button v-for="p in data.leaderboard.slice(0, showAll ? undefined : 8)" :key="p.id" type="button" class="prow" @click="openPlayer(p)">
            <span class="mono muted">{{ pad(p.rank) }}</span>
            <span class="prow__name">{{ p.nickname }}</span>
            <span class="mono muted small">{{ p.correctCount }}/{{ data.questions.length }}</span>
            <span class="mono strong right">{{ p.score }}</span>
          </button>
          <button v-if="data.leaderboard.length > 8 && !showAll" type="button" class="link more" @click="showAll = true">
            Les {{ data.leaderboard.length }} joueurs →
          </button>
        </section>
      </div>
    </template>

    <q-dialog v-model="playerOpen">
      <div class="theme-paper dialog card">
        <template v-if="player">
          <div class="dialog__head">
            <h2 class="h-m">{{ player.player.nickname }}</h2>
            <span class="mono">{{ player.player.score }} pts</span>
          </div>
          <div v-for="a in player.answers" :key="a.position" class="answer">
            <span class="mono muted">{{ pad(a.position + 1) }}</span>
            <span class="answer__text">{{ a.text }}</span>
            <span class="mono" :class="a.isCorrect ? 'ok' : 'ko'">
              {{ a.choiceIndexes.length ? a.choiceIndexes.map(i => CHOICE_LETTERS[i]).join('+') : '—' }}
            </span>
            <span class="mono right">{{ a.points }}</span>
          </div>
        </template>
        <p v-else class="muted">Chargement…</p>
      </div>
    </q-dialog>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { CHOICE_LETTERS } from '@quiz/shared'
import { api, download } from '@/api/http.js'

const route = useRoute()
const $q = useQuasar()
const data = ref(null)
const loading = ref(true)
const error = ref('')
const open = ref(null)
const showAll = ref(false)
const player = ref(null)
const playerOpen = ref(false)

const pad = n => String(n).padStart(2, '0')
const flag = q => q.successRate !== null && (q.successRate < 30 || q.successRate > 90)

onMounted(async () => {
  try {
    data.value = await api(`/sessions/${route.params.id}/stats`)
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
})

const dateLine = computed(() => {
  const s = data.value?.session
  if (!s?.startedAt) return '—'
  const d = new Date(s.startedAt)
  const day = d.toLocaleDateString('fr-FR')
  const t = x => new Date(x).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return s.endedAt ? `${day} · ${t(s.startedAt)} → ${t(s.endedAt)}` : `${day} · ${t(s.startedAt)}`
})

const kpis = computed(() => {
  const s = data.value.summary
  const min = s.durationMs ? Math.max(1, Math.round(s.durationMs / 60000)) : null
  return [
    { label: 'Joueurs', value: s.playerCount },
    { label: 'Bonnes réponses', value: s.successRate !== null ? `${s.successRate} %` : '—' },
    { label: 'Score moyen', value: s.averageScore.toLocaleString('fr-FR') },
    { label: 'Durée', value: min ? `${min} min` : '—' }
  ]
})

function exportCsv() {
  download(`/sessions/${route.params.id}/export.csv`, `session-${data.value.session.pin}.csv`).catch(e =>
    $q.notify({ type: 'negative', message: e.message })
  )
}

async function openPlayer(p) {
  player.value = null
  playerOpen.value = true
  try {
    player.value = await api(`/sessions/${route.params.id}/players/${p.id}`)
  } catch (e) {
    playerOpen.value = false
    $q.notify({ type: 'negative', message: e.message })
  }
}
</script>

<style lang="scss" scoped>
.page {
  padding-top: 32px;
}
.pad {
  padding: 32px 0;
}
.head {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 24px;
  padding-bottom: 20px;
}
.head__title {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.head__actions {
  margin-left: auto;
  display: flex;
  gap: 10px;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-top: 1.5px solid var(--ink);
  border-bottom: 1.5px solid var(--ink);
}
.kpi {
  padding: 14px 20px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-left: 1px solid var(--ink);
  font-size: 12px;
  &:first-child {
    border-left: 0;
    padding-left: 0;
  }
  &__value {
    font-size: 40px;
    letter-spacing: -1px;
  }
}
.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 48px;
  padding-top: 22px;
}
.section-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 8px;
}
.small {
  font-size: 12px;
}
.strong {
  font-weight: 600;
}
.right {
  text-align: right;
}
.tag {
  font-size: 11px;
  color: var(--accent-ink);
}
.qrow__line {
  width: 100%;
  display: grid;
  grid-template-columns: 32px minmax(0, 1.4fr) minmax(0, 1fr) 48px 64px;
  align-items: center;
  gap: 12px;
  min-height: 36px;
  padding: 0;
  border: 0;
  border-bottom: 1px solid var(--rule);
  background: transparent;
  font: 13px var(--font-body);
  color: inherit;
  text-align: left;
  cursor: pointer;
  &:hover {
    background: var(--surface);
  }
}
.qrow__text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.track {
  height: 10px;
  background: #e4dfd2;
  &__fill {
    display: block;
    height: 10px;
    background: var(--ink);
    &--flag {
      background: var(--accent);
    }
  }
}
.qrow__detail {
  padding: 10px 0 14px 44px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-bottom: 1px solid var(--rule);
}
.choice-stat {
  display: grid;
  grid-template-columns: 24px 1fr auto;
  gap: 10px;
  font-size: 13px;
  &.ok {
    font-weight: 600;
  }
}
.prow {
  width: 100%;
  display: grid;
  grid-template-columns: 34px minmax(0, 1fr) 44px 60px;
  align-items: center;
  min-height: 36px;
  padding: 0;
  border: 0;
  border-bottom: 1px solid var(--rule);
  background: transparent;
  font: 14px var(--font-body);
  color: inherit;
  text-align: left;
  cursor: pointer;
  &:hover {
    background: var(--surface);
  }
}
.prow__name {
  font-weight: 500;
}
.more {
  margin-top: 12px;
  font-size: 13px;
}
.dialog {
  width: min(560px, 92vw);
  max-height: 80vh;
  overflow: auto;
  padding: 20px 22px;
}
.dialog__head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding-bottom: 10px;
  border-bottom: 1.5px solid var(--ink);
}
.answer {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) 60px 48px;
  gap: 10px;
  align-items: center;
  min-height: 36px;
  border-bottom: 1px solid var(--rule);
  font-size: 13px;
  .ok {
    font-weight: 600;
  }
  .ko {
    color: var(--accent-ink);
  }
}
.answer__text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (max-width: 900px) {
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .kpi:nth-child(3) {
    border-left: 0;
    padding-left: 0;
  }
  .grid {
    grid-template-columns: 1fr;
  }
  .qrow__line {
    grid-template-columns: 28px minmax(0, 1fr) 60px 48px;
    .track {
      display: none;
    }
  }
}
</style>
