<script setup lang="ts">
import type { ProfileSummary } from '#shared/types/gallery'

const route = useRoute()
const query = computed(() => typeof route.query.q === 'string' ? route.query.q.trim() : '')
const input = ref(query.value)
watch(query, value => { input.value = value })

const { data, status, error, refresh } = await useFetch<{ profiles: ProfileSummary[] }>('/api/profiles', {
  query: { q: query },
})

function submitSearch() {
  const value = input.value.trim()
  return navigateTo({ path: '/buscar', query: value ? { q: value } : {} })
}

useSeoMeta({ title: 'Buscar perfiles · Idolgram' })
</script>

<template>
  <main id="contenido" class="account-page profile-search-page">
    <h1>Buscar perfiles</h1>
    <form class="profile-search-form account-form" role="search" @submit.prevent="submitSearch">
      <label class="sr-only" for="profile-query">Nombre, usuario o grupo</label>
      <input id="profile-query" v-model="input" type="search" maxlength="80" placeholder="Nombre, usuario o grupo">
      <button class="account-primary" type="submit">Buscar</button>
    </form>

    <div v-if="query" class="profile-search-results" aria-live="polite">
      <p v-if="status === 'pending'">Buscando…</p>
      <template v-else-if="error">
        <p class="account-error" role="alert">No se pudieron cargar los perfiles.</p>
        <button class="share-button" type="button" @click="refresh()">Reintentar</button>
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
      <p v-else>No encontramos perfiles para «{{ query }}».</p>
    </div>
  </main>
</template>
