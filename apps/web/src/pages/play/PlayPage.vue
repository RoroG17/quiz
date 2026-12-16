<template>
  <div class="play" :class="dark ? 'theme-stage' : 'theme-paper'">
    <header class="play__top">
      <span>{{ topLeft }}</span>
      <span>{{ topRight }}</span>
    </header>

    <p v-if="!p.connected && p.phase !== 'idle'" class="play__offline mono" role="status">○ Reconnexion…</p>

    <!-- Chargement -->
    <main v-if="p.phase === 'idle'" class="play__center">
      <p class="muted">Connexion à la partie…</p>
    </main>

    <!-- Attente du démarrage -->
    <main v-else-if="p.phase === 'lobby'" class="play__center play__center--low">
      <span class="mono hl small">● Tu es dans la partie</span>
      <h1 class="display big-name">{{ p.nickname }}</h1>
      <p class="lead">Garde les yeux sur l’écran de l’animateur : la première question arrive.</p>
      <div class="play__foot-line">
        <span class="muted small">Joueurs connectés</span>
        <span class="mono strong">{{ p.playerCount }}</span>
      </div>
    </main>

    <!-- Question -->
    <main v-else-if="p.phase === 'question' && p.question" class="question">
      <div class="question__meta mono">
        <span>{{ p.question.multiple ? 'PLUSIEURS RÉPONSES' : 'UNE RÉPONSE' }}</span>
        <span class="question__sec">{{ seconds }}<small> s</small></span>
      </div>
      <TimerBar :ratio="ratio" />
      <h1 class="display question__text">{{ frTypo(p.question.text) }}</h1>
      <span v-if="p.question.multiple" class="mono hint-multi">COCHE TOUTES LES BONNES RÉPONSES</span>
      <div class="question__choices">
        <ChoiceRow
          v-for="c in p.question.choices"
          :key="c.index"
          :letter="CHOICE_LETTERS[c.index]"
          :label="c.label"
          interactive
          :checkbox="p.question.multiple"
          :state="selected.includes(c.index) ? 'selected' : 'idle'"
          :disabled="sending || seconds === 0 || introMs > 0"
          @click="pick(c.index)"
        />
      </div>
      <button
        v-if="p.question.multiple"
        type="button"
        class="btn btn--primary btn--lg btn--block"
        :disabled="!selected.length || sending || seconds === 0"
        @click="send"
      >
        {{ validateLabel }} <span class="arrow" aria-hidden="true">→</span>
      </button>
      <p v-if="answerError" class="error" role="alert">{{ answerError }}</p>
      <MultiIntro :ms="introMs" />
    </main>

    <!-- Réponse envoyée -->
    <main v-else-if="p.phase === 'sent'" class="play__center">
      <span class="mono hl small">● Réponse envoyée</span>
      <p class="display sent">{{ pickedLetters }}</p>
      <p class="muted">Résultat quand le temps est écoulé.</p>
    </main>

    <!-- Arrivé pendant une question -->
    <main v-else-if="p.phase === 'waiting-next'" class="play__center">
      <span class="mono hl small">● Tu es dans la partie</span>
      <h1 class="display big-name">{{ p.nickname }}</h1>
      <p class="lead">Tu joues à partir de la prochaine question.</p>
    </main>

    <!-- Résultat de la question -->
    <main v-else-if="p.phase === 'result' && p.result" class="play__center play__center--low">
      <span class="mono hl small">{{ correctLine }}</span>
      <h1 class="display verdict">{{ verdict[0] }}<br />{{ verdict[1] }}</h1>
      <p class="mono points" :class="{ hl: p.result.points }">+{{ p.result.points }}</p>
      <dl class="stats">
        <div><dt>Score</dt><dd class="mono">{{ p.score }}</dd></div>
        <div><dt>Position</dt><dd class="mono">{{ pad(p.rank?.rank ?? 0) }} / {{ pad(p.rank?.totalPlayers ?? 0) }}</dd></div>
      </dl>
      <p v-if="p.rank?.gapToNext" class="muted small">{{ p.rank.gapToNext }} points derrière {{ p.rank.nextNickname }}.</p>
      <p v-else-if="p.rank?.rank === 1" class="muted small">Tu es en tête.</p>
    </main>

    <!-- Classement intermédiaire -->
    <main v-else-if="p.phase === 'rank' && p.rank" class="play__center play__center--low">
      <span class="mono muted small">Ta position</span>
      <h1 class="display rank" :class="{ hl: p.rank.rank === 1 }">{{ pad(p.rank.rank) }}</h1>
      <span class="mono muted small">sur {{ p.rank.totalPlayers }} joueurs · {{ p.score }} pts</span>
      <p v-if="p.rank.gapToNext" class="lead">{{ p.rank.gapToNext }} points derrière {{ p.rank.nextNickname }}.</p>
    </main>

    <!-- Résultat final -->
    <main v-else-if="p.phase === 'final' && p.final" class="play__center play__center--low">
      <span class="mono muted small">{{ p.nickname }}, tu finis</span>
      <h1 class="display rank hl">{{ pad(p.final.rank) }}</h1>
      <span class="mono muted small">sur {{ p.final.totalPlayers }} joueurs</span>
      <div class="final-grid">
        <div><span class="mono label">SCORE</span><span class="display val">{{ p.final.score }}</span></div>
        <div><span class="mono label">BONNES RÉPONSES</span><span class="display val">{{ p.final.correctCount }}/{{ p.final.totalQuestions }}</span></div>
      </div>
      <p class="muted small push">Le classement complet est sur l’écran de l’animateur.</p>
      <button type="button" class="btn btn--lg btn--block" @click="leave">Rejoindre une autre partie <span class="arrow" aria-hidden="true">→</span></button>
    </main>

    <main v-else-if="p.phase === 'kicked' || p.phase === 'cancelled'" class="play__center">
      <h1 class="display h-l">{{ p.phase === 'kicked' ? 'Tu as été exclu de la partie.' : 'La partie est terminée.' }}</h1>
      <button type="button" class="btn btn--lg btn--block" @click="leave">Rejoindre une autre partie</button>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, toRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { CHOICE_LETTERS } from '@quiz/shared'
import ChoiceRow from '@/components/ChoiceRow.vue'
import MultiIntro from '@/components/MultiIntro.vue'
import TimerBar from '@/components/TimerBar.vue'
import { useCountdown } from '@/composables/useCountdown.js'
import { frTypo } from '@/composables/typo.js'
import { usePlayerStore } from '@/stores/player.js'

const p = usePlayerStore()
const route = useRoute()
const router = useRouter()
const selected = ref([])
const sending = ref(false)
const answerError = ref('')

const pad = n => String(n).padStart(2, '0')
const dark = computed(() => p.phase === 'result')

onMounted(async () => {
  if (p.playerId && p.pin === route.params.pin) return
  try {
    await p.rejoin()
  } catch {
    router.replace({ name: 'join', query: { pin: route.params.pin } })
  }
})

watch(
  () => p.question?.questionId,
  () => {
    selected.value = []
    answerError.value = ''
  }
)

const { seconds, ratio, introMs } = useCountdown(
  computed(() => (p.phase === 'question' ? p.question?.endsAt : null)),
  computed(() => p.question?.timeLimit),
  toRef(p, 'offset')
)

const topLeft = computed(() => {
  if (['question', 'sent', 'result'].includes(p.phase) && p.question) {
    return `QUESTION ${pad(p.question.index + 1)} / ${pad(p.question.total ?? p.questionCount)}`
  }
  return (p.title || 'quiz.').toUpperCase()
})
const topRight = computed(() => {
  if (p.phase === 'final') return 'TERMINÉ'
  if (p.phase === 'result') return p.nickname.toUpperCase()
  return p.pin ? `PIN ${p.pin.slice(0, 3)} ${p.pin.slice(3)}` : ''
})

const validateLabel = computed(() => {
  const n = selected.value.length
  if (!n) return 'Coche au moins une réponse'
  return n > 1 ? `Valider ${n} réponses` : 'Valider ma réponse'
})

function pick(index) {
  if (p.question.multiple) {
    selected.value = selected.value.includes(index)
      ? selected.value.filter(i => i !== index)
      : [...selected.value, index].sort()
  } else {
    // Question simple : un appui envoie la réponse.
    selected.value = [index]
    send()
  }
}

async function send() {
  sending.value = true
  answerError.value = ''
  try {
    await p.answer(selected.value)
  } catch (e) {
    answerError.value = e.message
  } finally {
    sending.value = false
  }
}

const pickedLetters = computed(() => (p.picked ?? selected.value).map(i => CHOICE_LETTERS[i]).join(' + '))

const correctLine = computed(() => {
  const letters = (p.result?.correctIndexes ?? []).map(i => CHOICE_LETTERS[i]).join(' + ')
  return `${letters} — c’était ça`
})
const verdict = computed(() => {
  if (!p.result?.answered) return ['Pas de', 'réponse.']
  return p.result.isCorrect ? ['Tout', 'juste.'] : ['Raté.', '']
})

function leave() {
  p.leave()
  router.replace({ name: 'join' })
}
</script>

<style lang="scss" scoped>
.play {
  min-height: 100vh;
  max-width: 520px;
  margin: 0 auto;
  padding: 48px 20px 28px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.play.theme-stage,
.play.theme-paper {
  box-shadow: 0 0 0 100vmax var(--bg);
  clip-path: inset(0 -100vmax);
}
.play__top {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--fg-muted);
  padding-bottom: 12px;
  border-bottom: 1.5px solid var(--line-soft);
}
.theme-paper .play__top {
  border-color: var(--ink);
}
.play__offline {
  margin: 0;
  font-size: 12px;
  color: var(--accent-ink);
}
.play__center {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  &--low {
    justify-content: flex-end;
    padding-bottom: 24px;
  }
}
.small {
  font-size: 13px;
}
.strong {
  font-weight: 600;
  font-size: 20px;
}
.lead {
  margin: 0;
  font-size: 17px;
  line-height: 1.45;
  max-width: 320px;
}
.big-name {
  font-size: clamp(44px, 16vw, 64px);
  letter-spacing: -2px;
  overflow-wrap: anywhere;
}
.play__foot-line {
  margin-top: 48px;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding-top: 12px;
  border-top: 1px solid var(--rule);
}
.question {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.question__meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 12px;
  color: var(--muted);
}
.question__sec {
  font-size: 22px;
  font-weight: 600;
  color: var(--ink);
  small {
    font-size: 13px;
    color: var(--muted);
  }
}
.question__text {
  margin-top: 8px;
  font-size: 28px;
  line-height: 1.05;
  letter-spacing: -0.6px;
}
.hint-multi {
  font-size: 12px;
  color: var(--accent-ink);
}
.question__choices {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 6px;
  :deep(.choice) {
    flex: 1;
    max-height: 92px;
  }
}
.sent {
  margin: 0;
  font-size: 40px;
  letter-spacing: -1px;
}
.verdict {
  font-size: 76px;
  line-height: 0.88;
  letter-spacing: -3px;
}
.points {
  margin: 4px 0 0;
  font-size: 40px;
  font-weight: 600;
}
.stats {
  margin: 24px 0 0;
  border-top: 1px solid var(--line-soft);
  div {
    display: flex;
    justify-content: space-between;
    align-items: center;
    height: 52px;
    border-bottom: 1px solid var(--line-soft);
  }
  dt {
    font-size: 14px;
    color: var(--fg-muted);
  }
  dd {
    margin: 0;
    font-size: 22px;
    font-weight: 600;
  }
}
.rank {
  font-size: 168px;
  line-height: 0.8;
  letter-spacing: -8px;
}
.final-grid {
  margin-top: 20px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-top: 1.5px solid var(--ink);
  border-bottom: 1.5px solid var(--ink);
  > div {
    padding: 14px 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    &:first-child {
      border-right: 1px solid var(--ink);
    }
    &:last-child {
      padding-left: 16px;
    }
  }
  .label {
    font-size: 11px;
    color: var(--muted);
  }
  .val {
    font-size: 32px;
  }
}
.push {
  margin-top: 32px;
}
.error {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--accent-ink);
}
</style>
