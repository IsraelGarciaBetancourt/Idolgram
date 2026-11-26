<script setup lang="ts">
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
  <header class="site-header">
    <div class="page-width site-header-inner">
      <a class="brand" :href="base" aria-label="Idolgram, inicio">
        <img class="brand-icon" :src="`${base}icons/idolgram-logo-96.png`" alt="" width="36" height="36">
        <span>Idolgram</span>
      </a>
      <nav class="account-nav" aria-label="Navegación principal">
        <NuxtLink to="/buscar">Buscar</NuxtLink>
        <template v-if="session?.account">
          <NuxtLink :to="`/idol/${session.account.username}`">Mi perfil</NuxtLink>
          <NuxtLink to="/publicar" class="account-publish-link">Publicar</NuxtLink>
          <button type="button" :disabled="signingOut" @click="signOut">Salir</button>
        </template>
        <NuxtLink v-else to="/cuenta">Iniciar sesión</NuxtLink>
      </nav>
    </div>
    <p v-if="signOutError" class="page-width account-error" role="alert">{{ signOutError }}</p>
  </header>
</template>
