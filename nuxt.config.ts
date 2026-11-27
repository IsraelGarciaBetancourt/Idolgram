import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-11-25',
  debug: false,
  nitro: { preset: 'node-server', debug: false, timing: false, experimental: { websocket: true } },
  css: ['~/assets/css/main.css', '~/assets/css/experience.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  runtimeConfig: {
    dataDir: './data',
    seedDemo: true,
    moderatorProfileId: '',
    push: { publicKey: '', privateKey: '', subject: '' },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'es' },
      title: 'Idolgram',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      meta: [
        { name: 'description', content: 'Explora los perfiles y las galerías de tus idols.' },
        { name: 'theme-color', content: '#100e17' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'Idolgram' },
      ],
    },
  },
})
