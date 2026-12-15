<template>
  <component
    :is="interactive ? 'button' : 'div'"
    :type="interactive ? 'button' : undefined"
    class="choice"
    :class="[`choice--${state}`, `choice--${size}`]"
    :aria-pressed="interactive ? String(state === 'selected') : undefined"
    :disabled="interactive && disabled ? true : undefined"
  >
    <span class="choice__letter">{{ letter }}</span>
    <span class="choice__label">{{ label }}</span>
    <span v-if="checkbox" class="choice__box" aria-hidden="true">
      <svg v-if="state === 'selected'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2">
        <path d="M4 12.5l5 5L20 6.5" />
      </svg>
    </span>
    <svg
      v-if="state === 'correct'"
      class="choice__check"
      width="28"
      height="28"
      viewBox="0 0 24 24"
      role="img"
      aria-label="Bonne réponse"
    >
      <path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" />
    </svg>
    <slot />
  </component>
</template>

<script setup>
/**
 * Ligne de choix A–D (socle UI). États : idle, selected, correct, wrong, muted.
 * Tailles : sm (aperçu d'import), md (téléphone), stage (écran projeté).
 */
defineProps({
  letter: { type: String, required: true },
  label: { type: String, required: true },
  state: { type: String, default: 'idle' },
  size: { type: String, default: 'md' },
  interactive: { type: Boolean, default: false },
  checkbox: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false }
})
</script>

<style lang="scss" scoped>
.choice {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 0 16px 0 0;
  border: 1.5px solid var(--line);
  background: var(--surface);
  color: var(--ink);
  text-align: left;
  font: inherit;
  border-radius: 0;
  transition:
    background 0.1s,
    color 0.1s;

  &__letter {
    align-self: stretch;
    width: 56px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border-right: 1.5px solid var(--line);
    font-family: var(--font-mono);
    font-weight: 600;
    font-size: 20px;
  }
  &__label {
    flex: 1;
    min-width: 0;
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 22px;
    overflow-wrap: anywhere;
    padding: 12px 0;
  }
  &__box {
    width: 26px;
    height: 26px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1.5px solid currentColor;
    color: var(--ink);
  }
  &__check {
    color: var(--hl);
    flex: none;
  }

  &--selected {
    background: var(--ink);
    color: var(--paper);
    .choice__letter {
      border-color: #5c594e;
    }
    .choice__box {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--ink);
    }
  }
  &--correct .choice__letter {
    background: var(--hl);
    border-color: var(--hl);
    color: #16150f;
  }
  &--wrong,
  &--muted {
    opacity: 0.45;
  }

  // Écran projeté : lignes pleine largeur sans fond.
  &--stage {
    background: transparent;
    color: var(--fg);
    border: 0;
    border-bottom: 1px solid var(--line-soft);
    padding: 0;
    gap: 28px;
    .choice__letter {
      width: 56px;
      height: 56px;
      align-self: center;
      border: 1.5px solid var(--fg);
      font-size: 24px;
    }
    .choice__label {
      font-weight: 500;
      font-size: clamp(26px, 3vw, 38px);
    }
  }
  &--stage.choice--correct .choice__letter {
    border-color: var(--hl);
  }

  &--sm {
    gap: 8px;
    min-height: 30px;
    padding-right: 10px;
    border-width: 1px;
    border-color: var(--rule);
    background: transparent;
    width: auto;
    .choice__letter {
      width: 28px;
      font-size: 12px;
      border-right-width: 1px;
      border-color: inherit;
    }
    .choice__label {
      font-family: var(--font-body);
      font-weight: 400;
      font-size: 13px;
      padding: 4px 0;
    }
  }
  &--sm.choice--correct {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
    .choice__letter {
      background: transparent;
      color: inherit;
      border-color: #5c594e;
    }
    .choice__check {
      display: none;
    }
  }

  &:is(button) {
    cursor: pointer;
    min-height: 64px;
    &:disabled {
      cursor: default;
    }
  }
}
</style>
