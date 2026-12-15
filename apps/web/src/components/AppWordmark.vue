<template>
  <router-link :to="to" class="wordmark" aria-label="quiz. — accueil">quiz<span>.</span></router-link>
</template>

<script setup>
defineProps({ to: { type: [String, Object], default: '/host' } })
</script>
