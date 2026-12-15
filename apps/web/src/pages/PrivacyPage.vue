<template>
  <article class="privacy container">
    <router-link :to="{ name: 'join' }" class="wordmark">quiz<span>.</span></router-link>
    <h1 class="display h-l">Données personnelles</h1>
    <section>
      <h2 class="h-m">Joueurs</h2>
      <p>
        Pour jouer, seul un pseudo est demandé : aucun nom réel ni email. Le pseudo et les réponses données pendant la
        partie sont visibles par l’animateur et conservés <strong>12 mois</strong> pour les statistiques du quiz. Passé
        ce délai, le pseudo est remplacé par un identifiant anonyme.
      </p>
      <p>
        Un jeton de reconnexion est gardé dans l’onglet du navigateur (sessionStorage) pour reprendre la partie après un
        rechargement. Il disparaît à la fermeture de l’onglet. Aucun cookie publicitaire ni traceur n’est utilisé.
      </p>
    </section>
    <section>
      <h2 class="h-m">Animateurs</h2>
      <p>
        Le compte animateur conserve l’email, le nom affiché et le mot de passe (stocké sous forme hachée). La suppression
        du compte efface ses quiz, ses sessions et les réponses associées. Les journaux techniques sont conservés 30 jours.
      </p>
    </section>
    <section>
      <h2 class="h-m">Contact</h2>
      <p>Pour exercer vos droits (accès, rectification, suppression), contactez l’éditeur de l’application.</p>
    </section>
  </article>
</template>

<style scoped>
.privacy {
  max-width: 720px;
  padding-top: 48px;
  padding-bottom: 64px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  line-height: 1.6;
}
section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
p {
  margin: 0;
}
</style>
