<template>
  <Transition name="intro">
    <div v-if="ms > 0" class="intro" :class="`intro--${size}`" role="alertdialog" aria-live="assertive" aria-label="Question à choix multiples">
      <div class="intro__box">
        <span class="mono intro__eyebrow">Attention</span>
        <p class="display intro__title">Plusieurs réponses<br />possibles</p>
        <p class="intro__sub">{{ sub }}</p>
        <span class="mono intro__count" aria-hidden="true">{{ Math.ceil(ms / 1000) }}</span>
      </div>
    </div>
  </Transition>
</template>

<script setup>
/** Pop-up affichée avant une question à choix multiples, le temps de l'intro (horloge serveur). */
defineProps({
  ms: { type: Number, required: true },
  size: { type: String, default: 'phone' }, // 'phone' | 'stage'
  sub: { type: String, default: 'Coche toutes les bonnes réponses, puis valide.' }
})
</script>

<style lang="scss" scoped>
.intro {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(20, 19, 16, 0.82);
}
.intro__box {
  width: min(100%, 440px);
  background: var(--paper);
  color: var(--ink);
  border-top: 6px solid var(--accent);
  padding: 28px 24px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: left;
}
.intro__eyebrow {
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent-ink);
}
.intro__title {
  margin: 0;
  font-size: 40px;
  line-height: 0.95;
  letter-spacing: -1px;
}
.intro__sub {
  margin: 0;
  font-size: 16px;
  line-height: 1.4;
}
.intro__count {
  align-self: flex-end;
  font-size: 44px;
  font-weight: 600;
  line-height: 1;
  color: var(--accent);
}
.intro--stage {
  .intro__box {
    width: min(100%, 900px);
    padding: 48px 56px 40px;
    gap: 18px;
  }
  .intro__eyebrow {
    font-size: 18px;
  }
  .intro__title {
    font-size: clamp(56px, 8vw, 110px);
    letter-spacing: -3px;
  }
  .intro__sub {
    font-size: 24px;
  }
  .intro__count {
    font-size: 96px;
  }
}
.intro-enter-active,
.intro-leave-active {
  transition: opacity 0.2s ease;
  .intro__box {
    transition: transform 0.25s ease;
  }
}
.intro-enter-from,
.intro-leave-to {
  opacity: 0;
  .intro__box {
    transform: translateY(16px) scale(0.97);
  }
}
@media (prefers-reduced-motion: reduce) {
  .intro-enter-active,
  .intro-leave-active,
  .intro-enter-active .intro__box,
  .intro-leave-active .intro__box {
    transition: none;
  }
}
</style>
