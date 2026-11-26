import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2026-11-25',
  debug: false,
  nitro: { preset: 'node-server', debug: false, timing: false },
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  runtimeConfig: {
    dataDir: './data',
    seedDemo: true,
    defaultProfile: 'minjae',
    moderatorProfileId: '',
  },
  app: {
    head: {
      htmlAttrs: { lang: 'es' },
      title: 'Idolgram',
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
