<script setup lang="ts">
import { House, Inbox, LogIn, Plus, Search, UserRound } from '@lucide/vue'

defineProps<{ home?: boolean }>()
const route = useRoute()
const base = useRuntimeConfig().app.baseURL
const { data: session } = await useAccount()
</script>

<template>
  <header class="site-header" :class="{ 'site-header--feed': home }">
    <div class="page-width site-header-inner">
      <NuxtLink class="brand" to="/" aria-label="Idolgram, inicio">
        <img class="brand-icon" :src="`${base}icons/idolgram-logo-96.png`" alt="" width="36" height="36">
        <span>Idolgram</span>
      </NuxtLink>
      <NuxtLink v-if="home" class="feed-header-publish" to="/publicar" aria-label="Publicar foto">
        <Plus :size="22" aria-hidden="true" />
      </NuxtLink>
      <nav class="account-nav" aria-label="Navegación principal">
        <NuxtLink to="/" :aria-current="route.path === '/' ? 'page' : undefined"><House :size="20" aria-hidden="true" /><span>Inicio</span></NuxtLink>
        <NuxtLink to="/buscar" :aria-current="route.path === '/buscar' ? 'page' : undefined"><Search :size="20" aria-hidden="true" /><span>Buscar</span></NuxtLink>
        <template v-if="session?.account">
          <NuxtLink to="/recibidos" :aria-current="route.path === '/recibidos' ? 'page' : undefined"><Inbox :size="20" aria-hidden="true" /><span>Recibidos</span></NuxtLink>
          <NuxtLink :to="`/idol/${session.account.username}`" :aria-current="route.path === `/idol/${session.account.username}` ? 'page' : undefined"><UserRound :size="20" aria-hidden="true" /><span>Mi perfil</span></NuxtLink>
          <NuxtLink to="/publicar" class="account-publish-link" :aria-current="route.path === '/publicar' ? 'page' : undefined"><Plus :size="20" aria-hidden="true" /><span>Publicar</span></NuxtLink>
          <SignOutButton />
        </template>
        <NuxtLink v-else to="/cuenta"><LogIn :size="20" aria-hidden="true" /><span>Iniciar sesión</span></NuxtLink>
      </nav>
    </div>
  </header>
</template>
