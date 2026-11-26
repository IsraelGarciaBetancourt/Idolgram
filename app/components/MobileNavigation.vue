<script setup lang="ts">
import { Compass, House, Plus, UserRound } from '@lucide/vue'

const route = useRoute()
const { data: session } = await useAccount()
const profilePath = computed(() => session.value?.account ? `/idol/${session.value.account.username}` : '/cuenta')
const isAccount = computed(() => route.path === profilePath.value || route.path.startsWith(`${profilePath.value}/`) || route.path === '/ajustes/perfil')
</script>

<template>
  <nav class="mobile-dock" aria-label="Navegación móvil">
    <NuxtLink to="/" :aria-current="route.path === '/' ? 'page' : undefined">
      <House :size="21" aria-hidden="true" /><span>Inicio</span>
    </NuxtLink>
    <NuxtLink to="/buscar" :aria-current="route.path === '/buscar' ? 'page' : undefined">
      <Compass :size="21" aria-hidden="true" /><span>Explorar</span>
    </NuxtLink>
    <NuxtLink to="/publicar" :aria-current="route.path === '/publicar' ? 'page' : undefined">
      <Plus :size="23" aria-hidden="true" /><span>Publicar</span>
    </NuxtLink>
    <NuxtLink :to="profilePath" :aria-current="isAccount ? 'page' : undefined">
      <ProfileAvatar v-if="session?.account?.avatarUrl" :src="session.account.avatarUrl" />
      <UserRound v-else :size="21" aria-hidden="true" />
      <span>{{ session?.account ? 'Mi perfil' : 'Cuenta' }}</span>
    </NuxtLink>
  </nav>
</template>
