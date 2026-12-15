<template>
  <div class="timer" role="progressbar" :aria-valuenow="Math.round(ratio * 100)" aria-valuemin="0" aria-valuemax="100" aria-label="Temps restant">
    <div class="timer__fill" :style="{ width: `${ratio * 100}%` }" />
  </div>
</template>

<script setup>
defineProps({ ratio: { type: Number, required: true } })
</script>

<style scoped>
.timer {
  position: relative;
  height: 4px;
  background: var(--line-soft);
}
.timer__fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: var(--hl);
}
</style>
