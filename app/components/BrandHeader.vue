<script setup lang="ts">
import { House, LogIn, LogOut, Plus, Search, UserRound } from '@lucide/vue'

defineProps<{ home?: boolean }>()
const base = useRuntimeConfig().app.baseURL
const { data: session, refresh } = await useAccount()
const signOutError = ref('')
const signingOut = ref(false)

async function signOut() {
  const username = session.value?.account?.username
  signingOut.value = true
  signOutError.value = ''
  try {
    await $fetch('/api/auth/logout', { method: 'POST', headers: accountHeaders })
    await refresh()
    if (username) await navigateTo(`/idol/${username}`)
  } catch {
    signOutError.value = 'No se pudo cerrar la sesión.'
  } finally {
    signingOut.value = false
  }
}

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
        <NuxtLink v-if="home" to="/"><House :size="20" aria-hidden="true" /><span>Inicio</span></NuxtLink>
        <NuxtLink to="/buscar"><Search v-if="home" :size="20" aria-hidden="true" /><span>Buscar</span></NuxtLink>
        <template v-if="session?.account">
          <NuxtLink :to="`/idol/${session.account.username}`"><UserRound v-if="home" :size="20" aria-hidden="true" /><span>Mi perfil</span></NuxtLink>
          <NuxtLink to="/publicar" class="account-publish-link"><Plus v-if="home" :size="20" aria-hidden="true" /><span>Publicar</span></NuxtLink>
          <button type="button" :disabled="signingOut" @click="signOut"><LogOut v-if="home" :size="20" aria-hidden="true" /><span>Salir</span></button>
        </template>
        <NuxtLink v-else to="/cuenta"><LogIn v-if="home" :size="20" aria-hidden="true" /><span>Iniciar sesión</span></NuxtLink>
      </nav>
    </div>
    <p v-if="signOutError" class="page-width account-error" role="alert">{{ signOutError }}</p>
  </header>
</template>
