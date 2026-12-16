// Configuration Quasar : https://v2.quasar.dev/quasar-cli-vite/quasar-config-file
import { defineConfig } from '#q-app'

export default defineConfig(() => ({
  boot: [],

  css: ['app.scss'],

  // Les icônes sont des SVG en ligne : aucune police d'icônes chargée.
  extras: [],

  build: {
    target: { browser: 'baseline-widely-available' },
    // Mode hash : le QR code pointe vers /#/join?pin=…, sans réglage serveur.
    vueRouterMode: 'hash',
    // URL du serveur Socket.io (alwaysdata en production, vide = même origine).
    // Lue dans le code via import.meta.env.SOCKET_URL.
    defineEnv: {
      SOCKET_URL: process.env.VITE_SOCKET_URL ?? ''
    },
    extendViteConf(viteConf) {
      viteConf.build ??= {}
      viteConf.build.chunkSizeWarningLimit = 600
    }
  },

  devServer: {
    port: 9000,
    open: false,
    // En dev, l'API est servie par le même origine via ce proxy : cookies first-party.
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: false },
      '/socket.io': { target: 'http://localhost:3000', ws: true }
    }
  },

  framework: {
    config: {
      notify: { position: 'top', timeout: 3500 }
    },
    lang: 'fr',
    plugins: ['Notify', 'Dialog', 'AppFullscreen']
  },

  animations: [],

  sourceFiles: {},

  ssr: { prodPort: 3000, middlewares: ['render'] },
  pwa: { workboxMode: 'GenerateSW' }
}))
