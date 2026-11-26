<script setup lang="ts">
const base = useRuntimeConfig().app.baseURL
const route = useRoute()
useHead({
  link: [
    { rel: 'manifest', href: `${base}manifest.webmanifest` },
    { rel: 'apple-touch-icon', href: `${base}icons/idolgram-apple-180.png` },
    { rel: 'icon', type: 'image/png', sizes: '192x192', href: `${base}icons/idolgram-192.png` },
  ],
})
</script>

<template>
  <a class="skip-link" href="#contenido">Saltar al contenido</a>
  <NuxtRouteAnnouncer />
  <BrandHeader :home="route.meta.homeFeed === true" :class="{ 'site-header--custom-mobile': route.meta.mobileProfile || route.meta.mobileSearch || route.meta.mobileViewer }" />
  <MobileNavigation v-if="!route.meta.mobileViewer" />
  <NuxtPage />
</template>
