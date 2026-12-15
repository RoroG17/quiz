<template>
  <div class="auth container">
    <AppWordmark :to="{ name: 'login' }" />
    <div class="auth__body">
      <span class="eyebrow">{{ eyebrow }}</span>
      <h1 class="display h-l">{{ title }}</h1>
      <slot />
    </div>
  </div>
</template>

<script setup>
import AppWordmark from '@/components/AppWordmark.vue'

defineProps({ eyebrow: String, title: String })
</script>

<style scoped>
.auth {
  max-width: 480px;
  padding-top: 48px;
  padding-bottom: 48px;
  display: flex;
  flex-direction: column;
  gap: 40px;
}
.auth__body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>
