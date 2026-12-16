<template>
  <div class="theme-stage live">
    <!-- En-tête commun -->
    <header class="live__head container">
      <template v-if="s.status === 'LOBBY' || !s.status">
        <AppWordmark />
        <span class="mono muted">{{ s.title }}<template v-if="s.questionCount"> · {{ s.questionCount }} questions</template></span>
      </template>
      <template v-else>
        <span class="mono strong">{{ counter }}</span>
        <span class="mono muted">{{ s.status === 'FINISHED' ? `${s.title} · ${s.final?.playerCount ?? 0} joueurs` : s.title }}</span>
      </template>
      <span class="mono muted live__state">
        <template v-if="!s.connected">○ reconnexion…</template>
        <template v-else-if="s.status === 'LOBBY'">● room {{ s.lobby.locked ? 'verrouillée' : 'ouverte' }}</template>
        <template v-else-if="s.pin">PIN {{ spacedPin }}</template>
      </span>
      <button
        v-if="$q.fullscreen.isCapable"
        type="button"
        class="mono live__fs"
        :aria-pressed="$q.fullscreen.isActive"
        title="Plein écran (touche F)"
        @click="toggleFullscreen"
      >
        {{ $q.fullscreen.isActive ? '⤡ Quitter le plein écran' : '⤢ Plein écran' }}
      </button>
    </header>
    <TimerBar v-if="s.status === 'QUESTION'" class="container live__timer" :ratio="ratio" />
    <div v-else class="container"><hr class="live__rule" /></div>

    <p v-if="s.error" class="container live__error" role="alert">
      {{ s.error.message }} <router-link :to="{ name: 'quizzes' }">Retour à mes quiz</router-link>
    </p>

    <!-- Salle d'attente -->
    <main v-if="s.status === 'LOBBY'" class="container lobby">
      <div class="lobby__pin">
        <span class="mono muted big-hint">Sur {{ joinHost }}, entrez le code</span>
        <h1 class="display lobby__code num">{{ spacedPin }}</h1>
      </div>
      <div class="lobby__qr">
        <div class="lobby__qr-box"><QrCode v-if="s.joinUrl" :value="s.joinUrl" /></div>
        <span class="mono muted small">ou scannez avec votre téléphone</span>
      </div>
      <section class="lobby__players">
        <div class="lobby__count">
          <span class="display hl">{{ s.lobby.count }}</span>
          <span class="muted">
            joueur{{ s.lobby.count > 1 ? 's' : '' }} prêt{{ s.lobby.count > 1 ? 's' : '' }}
            <template v-if="s.lobby.count"> — cliquez sur un pseudo pour l’exclure</template>
          </span>
        </div>
        <p class="lobby__names">
          <template v-for="(p, i) in s.lobby.players" :key="p.id">
            <button type="button" class="name" :class="{ 'name--off': !p.connected }" @click="kick(p)">{{ p.nickname }}</button>
            <span v-if="i < s.lobby.players.length - 1" class="sep" aria-hidden="true"> / </span>
          </template>
          <span v-if="!s.lobby.count" class="muted">En attente des premiers joueurs…</span>
        </p>
      </section>
    </main>

    <!-- Question en cours -->
    <main v-else-if="s.status === 'QUESTION' && s.question" class="container question">
      <div class="question__top">
        <div class="question__text">
          <span v-if="s.question.multiple" class="mono hl">Plusieurs réponses possibles</span>
          <h1 class="display question__title">{{ frTypo(s.question.text) }}</h1>
        </div>
        <div class="question__side">
          <div>
            <span class="display figure">{{ seconds }}<small class="muted">s</small></span>
            <span class="mono muted small">restantes</span>
          </div>
          <div>
            <span class="display figure figure--sm">{{ s.progress.answered }}<span class="muted">/{{ s.progress.expected }}</span></span>
            <span class="mono muted small">ont répondu</span>
          </div>
        </div>
      </div>
      <div class="rows">
        <ChoiceRow v-for="c in s.question.choices" :key="c.index" :letter="CHOICE_LETTERS[c.index]" :label="c.label" size="stage" />
      </div>
      <MultiIntro :ms="introMs" size="stage" sub="Les joueurs devront cocher toutes les bonnes réponses." />
    </main>

    <!-- Révélation -->
    <main v-else-if="s.status === 'REVEAL' && s.reveal" class="container question">
      <div class="question__top question__top--end">
        <h1 class="display question__title question__title--sm">{{ frTypo(s.reveal.text) }}</h1>
        <div v-if="s.reveal.correctCount !== null" class="question__side">
          <div>
            <span class="display figure hl">{{ s.reveal.correctCount }}<span class="muted">/{{ s.reveal.playerCount }}</span></span>
            <span class="mono muted small">ont exactement {{ correctLetters }}</span>
          </div>
        </div>
      </div>
      <div class="rows">
        <ChoiceRow
          v-for="c in s.reveal.choices"
          :key="c.index"
          :letter="CHOICE_LETTERS[c.index]"
          :label="c.label"
          size="stage"
          :state="s.reveal.correctIndexes.includes(c.index) ? 'correct' : 'wrong'"
        >
          <span class="bar">
            <span class="bar__fill" :class="{ 'bar__fill--ok': s.reveal.correctIndexes.includes(c.index) }" :style="{ width: barWidth(c.index) }" />
            <span class="mono bar__n">{{ s.reveal.distribution[c.index] }}</span>
          </span>
        </ChoiceRow>
      </div>
    </main>

    <!-- Classement intermédiaire -->
    <main v-else-if="s.status === 'LEADERBOARD' && s.leaderboard" class="container board">
      <span class="mono hl">Classement après la question {{ s.index + 1 }}</span>
      <ol class="board__list">
        <li v-for="p in s.leaderboard.top" :key="p.id" class="board__row">
          <span class="mono muted">{{ pad(p.rank) }}</span>
          <span class="board__name">{{ p.nickname }}</span>
          <span v-if="p.delta > 0" class="mono hl small" :aria-label="`gagne ${p.delta} place${p.delta > 1 ? 's' : ''}`">▲{{ p.delta }}</span>
          <span class="mono board__score">{{ p.score }}</span>
        </li>
      </ol>
    </main>

    <!-- Classement final -->
    <main v-else-if="s.status === 'FINISHED' && s.final" class="container final">
      <template v-if="winner">
        <span class="mono hl">Vainqueur</span>
        <div class="final__winner">
          <span class="mono hl final__rank">01</span>
          <span class="display final__name">{{ winner.nickname }}</span>
          <span class="mono final__score">{{ winner.score }}</span>
        </div>
        <div v-for="p in podium" :key="p.id" class="final__row">
          <span class="mono muted">{{ pad(p.rank) }}</span>
          <span class="final__row-name">{{ p.nickname }}</span>
          <span class="mono">{{ p.score }}</span>
        </div>
        <div class="final__rest">
          <div v-for="p in rest" :key="p.id" class="final__small">
            <span class="mono muted">{{ pad(p.rank) }}</span>
            <span>{{ p.nickname }}</span>
            <span class="mono">{{ p.score }}</span>
          </div>
        </div>
      </template>
      <p v-else class="muted">Aucun joueur n’a participé.</p>
    </main>

    <main v-else-if="s.status === 'CANCELLED'" class="container final">
      <h1 class="display h-l">Session annulée</h1>
    </main>

    <!-- Barre de commandes -->
    <footer class="container live__foot">
      <template v-if="s.status === 'LOBBY'">
        <button class="btn btn--soft" type="button" @click="toggleLock">
          {{ s.lobby.locked ? 'Déverrouiller la room' : 'Verrouiller la room' }}
        </button>
        <button class="btn btn--soft" type="button" @click="cancel">Annuler</button>
        <button class="btn btn--accent btn--lg push" type="button" :disabled="!s.lobby.count || busy" @click="startQuiz">
          Lancer la première question <span aria-hidden="true">→</span>
        </button>
      </template>
      <template v-else-if="s.status === 'QUESTION'">
        <span class="muted small">Fermeture automatique à 0 s ou quand tout le monde a répondu.</span>
        <button class="btn btn--lg push" type="button" :disabled="busy" @click="run(s.close)">
          Clôturer maintenant <span aria-hidden="true">→</span>
        </button>
      </template>
      <template v-else-if="s.status === 'REVEAL'">
        <span class="muted small">Chaque choix coché compte : un joueur peut apparaître sur plusieurs lignes.</span>
        <button class="btn btn--soft push" type="button" :disabled="busy" @click="run(s.next)">
          {{ isLast ? 'Terminer' : 'Question suivante' }}
        </button>
        <button class="btn btn--accent btn--lg" type="button" :disabled="busy" @click="run(s.showLeaderboard)">
          Classement <span aria-hidden="true">→</span>
        </button>
      </template>
      <template v-else-if="s.status === 'LEADERBOARD'">
        <button class="btn btn--soft" type="button" @click="endNow">Terminer maintenant</button>
        <button class="btn btn--accent btn--lg push" type="button" :disabled="busy" @click="run(s.next)">
          {{ isLast ? 'Classement final' : 'Question suivante' }} <span aria-hidden="true">→</span>
        </button>
      </template>
      <template v-else-if="s.status === 'FINISHED' || s.status === 'CANCELLED'">
        <router-link class="btn btn--soft" :to="{ name: 'quizzes' }">Terminer la session</router-link>
        <router-link
          v-if="s.status === 'FINISHED'"
          class="btn btn--accent btn--lg push"
          :to="{ name: 'stats', params: { id: s.sessionId } }"
        >
          Statistiques <span aria-hidden="true">→</span>
        </router-link>
      </template>
    </footer>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, toRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { CHOICE_LETTERS } from '@quiz/shared'
import AppWordmark from '@/components/AppWordmark.vue'
import ChoiceRow from '@/components/ChoiceRow.vue'
import MultiIntro from '@/components/MultiIntro.vue'
import QrCode from '@/components/QrCode.vue'
import TimerBar from '@/components/TimerBar.vue'
import { useCountdown } from '@/composables/useCountdown.js'
import { frTypo } from '@/composables/typo.js'
import { useHostLiveStore } from '@/stores/hostLive.js'

const s = useHostLiveStore()
const route = useRoute()
const router = useRouter()
const $q = useQuasar()
const busy = ref(false)

onMounted(() => {
  s.connect(route.params.sessionId)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  s.disconnect()
  window.removeEventListener('keydown', onKey)
  // On ne reste pas en plein écran en quittant l'écran de présentation.
  if ($q.fullscreen.isActive) $q.fullscreen.exit().catch(() => {})
})

// ───────────── Plein écran ─────────────
// Le navigateur n'autorise le plein écran qu'après un geste de l'utilisateur :
// bouton dans l'en-tête, touche F, ou automatiquement au lancement du quiz.
function enterFullscreen() {
  if ($q.fullscreen.isCapable && !$q.fullscreen.isActive) $q.fullscreen.request().catch(() => {})
}
function toggleFullscreen() {
  $q.fullscreen.toggle().catch(() => {})
}
function onKey(e) {
  const t = e.target
  if (e.ctrlKey || e.metaKey || e.altKey || t?.isContentEditable || ['INPUT', 'TEXTAREA'].includes(t?.tagName)) return
  if (e.key === 'f' || e.key === 'F') toggleFullscreen()
}
function startQuiz() {
  enterFullscreen()
  run(s.start)
}

const pad = n => String(n).padStart(2, '0')
const spacedPin = computed(() => (s.pin ? `${s.pin.slice(0, 3)} ${s.pin.slice(3)}` : ''))
const joinHost = computed(() => {
  try {
    return new URL(s.joinUrl).host
  } catch {
    return 'le site'
  }
})
const counter = computed(() =>
  s.status === 'FINISHED' ? `Fin · ${pad(s.questionCount)} / ${pad(s.questionCount)}` : `${pad(s.index + 1)} / ${pad(s.questionCount)}`
)
const isLast = computed(() => s.index === s.questionCount - 1)

const { seconds, ratio, introMs } = useCountdown(
  computed(() => (s.status === 'QUESTION' ? s.question?.endsAt : null)),
  computed(() => s.question?.timeLimit),
  toRef(s, 'offset')
)

const correctLetters = computed(() => s.reveal?.correctIndexes.map(i => CHOICE_LETTERS[i]).join(' + '))
const maxVotes = computed(() => Math.max(1, ...(s.reveal?.distribution ?? [0])))
const barWidth = i => `${Math.round((100 * (s.reveal.distribution[i] ?? 0)) / maxVotes.value)}%`

const winner = computed(() => s.final?.leaderboard[0])
const podium = computed(() => s.final?.leaderboard.slice(1, 3) ?? [])
const rest = computed(() => s.final?.leaderboard.slice(3, 24) ?? [])

async function run(action) {
  busy.value = true
  try {
    await action()
  } catch (e) {
    $q.notify({ type: 'negative', message: e.message })
  } finally {
    busy.value = false
  }
}

function kick(p) {
  $q.dialog({
    title: `Exclure ${p.nickname} ?`,
    message: 'Le joueur quittera la partie et ne pourra pas revenir avec ce pseudo.',
    cancel: 'Annuler',
    ok: 'Exclure'
  }).onOk(() => run(() => s.kick(p.id)))
}

const toggleLock = () => run(() => s.setLocked(!s.lobby.locked))

function cancel() {
  $q.dialog({ title: 'Annuler la session ?', cancel: 'Non', ok: 'Annuler la session' }).onOk(async () => {
    await run(s.end)
    router.push({ name: 'quizzes' })
  })
}

function endNow() {
  $q.dialog({
    title: 'Terminer maintenant ?',
    message: 'Les questions restantes ne seront pas jouées.',
    cancel: 'Continuer',
    ok: 'Terminer'
  }).onOk(() => run(s.end))
}
</script>

<style lang="scss" scoped>
.live {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.live__head {
  min-height: 72px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 24px;
  font-size: 14px;
}
.strong {
  font-weight: 600;
}
.live__state {
  margin-left: auto;
}
.live__fs {
  border: 1px solid var(--stage-rule);
  background: transparent;
  color: var(--stage-muted);
  font-size: 13px;
  padding: 6px 10px;
  cursor: pointer;
  &:hover,
  &:focus-visible {
    color: var(--stage-text);
    border-color: var(--stage-muted);
  }
}
.live__rule {
  border: 0;
  border-top: 1px solid var(--stage-rule);
  margin: 0;
}
.live__error {
  margin: 16px auto 0;
  color: var(--stage-accent);
}
.small {
  font-size: 13px;
}
.big-hint {
  font-size: 16px;
}
.push {
  margin-left: auto;
}
main {
  flex: 1;
}
.live__foot {
  min-height: 88px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  border-top: 1px solid var(--stage-rule);
  padding-top: 16px;
  padding-bottom: 16px;
}

// Salle d'attente
.lobby {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 260px;
  gap: 40px 48px;
  padding-top: 40px;
  padding-bottom: 24px;
  align-content: start;
}
.lobby__code {
  font-size: clamp(96px, 16vw, 200px);
  line-height: 0.85;
  letter-spacing: -0.03em;
}
.lobby__pin {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.lobby__qr {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lobby__qr-box {
  background: var(--paper);
  padding: 14px;
}
.lobby__players {
  grid-column: 1 / -1;
  border-top: 1px solid var(--stage-rule);
  padding-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.lobby__count {
  display: flex;
  align-items: baseline;
  gap: 14px;
  font-size: 18px;
  .display {
    font-size: 44px;
  }
}
.lobby__names {
  margin: 0;
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 500;
  line-height: 1.45;
}
.name {
  border: 0;
  background: transparent;
  padding: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
  &:hover {
    color: var(--stage-accent);
    text-decoration: line-through;
  }
  &--off {
    color: var(--stage-muted);
  }
}
.sep {
  color: #5c594e;
}

// Question / révélation
.question {
  display: flex;
  flex-direction: column;
  padding-top: 32px;
}
.question__top {
  display: flex;
  align-items: flex-start;
  gap: 48px;
  padding-bottom: 28px;
  &--end {
    align-items: flex-end;
  }
}
.question__text {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
  .mono {
    font-size: 15px;
  }
}
.question__title {
  font-size: clamp(34px, 4.6vw, 58px);
  line-height: 1.02;
  &--sm {
    flex: 1;
    font-size: clamp(28px, 3.5vw, 44px);
  }
}
.question__side {
  width: 190px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  align-items: flex-end;
  text-align: right;
  > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
}
.figure {
  font-size: 72px;
  line-height: 0.9;
  small {
    font-size: 28px;
  }
  &--sm {
    font-size: 40px;
  }
}
.rows {
  flex: 1;
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--stage-rule);
  :deep(.choice) {
    flex: 1;
    min-height: 84px;
  }
}
.bar {
  flex: 1.2;
  display: flex;
  align-items: center;
  gap: 16px;
  &__fill {
    height: 28px;
    min-width: 2px;
    background: var(--stage-text);
    &--ok {
      background: var(--stage-accent);
    }
  }
  &__n {
    font-size: 22px;
    font-weight: 600;
  }
}

// Classements
.board {
  padding-top: 32px;
}
.board__list {
  list-style: none;
  margin: 16px 0 0;
  padding: 0;
}
.board__row {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr) auto 140px;
  align-items: baseline;
  gap: 16px;
  padding: 14px 0;
  border-bottom: 1px solid var(--stage-rule);
  font-size: 28px;
}
.board__name {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 44px;
  letter-spacing: -1px;
}
.board__score {
  text-align: right;
}
.final {
  padding-top: 28px;
  display: flex;
  flex-direction: column;
}
.final__winner {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 16px;
  padding-bottom: 8px;
}
.final__rank {
  font-size: 48px;
  font-weight: 600;
}
.final__name {
  font-size: clamp(64px, 10vw, 128px);
  line-height: 1;
  overflow-wrap: anywhere;
}
.final__score {
  font-size: 40px;
  font-weight: 600;
}
.final__row {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 16px;
  min-height: 76px;
  align-content: center;
  border-top: 1px solid var(--stage-rule);
  font-size: 26px;
  &:last-of-type {
    border-bottom: 1px solid var(--stage-rule);
  }
}
.final__row-name {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 52px;
  letter-spacing: -1px;
}
.final__rest {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 48px;
  padding-top: 14px;
}
.final__small {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr) auto;
  align-items: center;
  min-height: 36px;
  border-bottom: 1px solid #2a2820;
  font-size: 16px;
}
@media (max-width: 900px) {
  .lobby {
    grid-template-columns: 1fr;
  }
  .lobby__qr {
    max-width: 260px;
  }
  .question__top {
    flex-direction: column;
    gap: 20px;
  }
  .question__side {
    flex-direction: row;
    align-items: flex-start;
    text-align: left;
    width: auto;
  }
  .final__rest {
    grid-template-columns: 1fr;
  }
}
</style>
