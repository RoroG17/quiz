<template>
  <div class="theme-paper notfound container">
    <span class="wordmark">quiz<span>.</span></span>
    <span class="eyebrow">Erreur 404</span>
    <h1 class="display h-xl">Page introuvable</h1>
    <div class="actions">
      <router-link class="btn btn--primary" :to="{ name: 'join' }">Rejoindre une partie</router-link>
      <router-link class="btn" :to="{ name: 'quizzes' }">Espace animateur</router-link>
    </div>
  </div>
</template>

<style scoped>
.notfound {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 16px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 12px;
}
</style>
