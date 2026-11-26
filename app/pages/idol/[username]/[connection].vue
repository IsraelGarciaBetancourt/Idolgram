<script setup lang="ts">
import type { ProfileSummary } from '#shared/types/gallery'

definePageMeta({ key: route => route.path })
const route = useRoute()
const username = String(route.params.username).toLowerCase()
const connection = String(route.params.connection)
if (!/^[a-z0-9_]{3,30}$/.test(username) || !['seguidores', 'seguidos'].includes(connection)) {
  throw createError({ statusCode: 404, fatal: true })
}
const title = connection === 'seguidores' ? 'Seguidores' : 'Seguidos'
const type = connection === 'seguidores' ? 'followers' : 'following'
const { data, error, refresh } = await useFetch<{ profiles: ProfileSummary[], nextAfter: string | null }>(
  `/api/profiles/${username}/connections`,
  { query: { type }, deep: true },
)
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, fatal: true })
const loadingMore = ref(false)
const pageError = ref('')

async function loadMore() {
  if (!data.value?.nextAfter || loadingMore.value) return
  loadingMore.value = true
  pageError.value = ''
  try {
    const result = await $fetch(`/api/profiles/${username}/connections`, { query: { type, after: data.value.nextAfter } })
    data.value.profiles.push(...result.profiles)
    data.value.nextAfter = result.nextAfter
  } catch {
    pageError.value = 'No se pudieron cargar más perfiles.'
  } finally {
    loadingMore.value = false
  }
}

useSeoMeta({ title: `${title} de @${username} · Idolgram` })
</script>

<template>
  <main id="contenido" class="account-page profile-search-page">
    <NuxtLink :to="`/idol/${username}`" class="back-link">Volver al perfil</NuxtLink>
    <h1>{{ title }}</h1>
    <div class="profile-search-results">
      <template v-if="error">
        <p class="account-error" role="alert">No se pudo cargar la lista.</p>
        <button type="button" class="share-button" @click="refresh()">Reintentar</button>
      </template>
      <ul v-else-if="data?.profiles.length">
        <li v-for="profile in data.profiles" :key="profile.username">
          <NuxtLink :to="`/idol/${profile.username}`" class="profile-search-result">
            <ProfileAvatar :src="profile.avatarUrl" />
            <span>
              <strong>{{ profile.displayName }}</strong>
              <OfficialBadge v-if="profile.isOfficial" />
              <span class="profile-search-meta">@{{ profile.username }}<template v-if="profile.groupName"> · {{ profile.groupName }}</template></span>
            </span>
          </NuxtLink>
        </li>
      </ul>
      <p v-else>{{ connection === 'seguidores' ? 'Este perfil aún no tiene seguidores.' : 'Este perfil aún no sigue a nadie.' }}</p>
      <p v-if="pageError" class="account-error" role="alert">{{ pageError }}</p>
      <button v-if="data?.nextAfter" type="button" class="share-button" :disabled="loadingMore" @click="loadMore">
        {{ loadingMore ? 'Cargando…' : 'Ver más' }}
      </button>
    </div>
  </main>
</template>
