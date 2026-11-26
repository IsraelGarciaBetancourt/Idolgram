<script setup lang="ts">
import { ArrowLeft, Search } from '@lucide/vue'
import type { Discovery, FollowState, ProfileSummary } from '#shared/types/gallery'

definePageMeta({ mobileSearch: true })
useSeoMeta({ title: 'Explorar · Idolgram' })

const route = useRoute()
const query = computed(() => typeof route.query.q === 'string' ? route.query.q.trim().slice(0, 80) : '')
const input = ref(query.value)
const filters = [
  { id: 'todo', label: 'Todo' },
  { id: 'perfiles', label: 'Perfiles' },
  { id: 'fotos', label: 'Fotos' },
] as const
const activeFilter = computed(() => filters.find(filter => filter.id === route.query.vista)?.id ?? 'todo')
const { data: session } = await useAccount()
const { data, status, error, refresh } = await useFetch<Discovery>('/api/discover', { query: { q: query } })
const { restore } = usePhotoReturn(data)
onMounted(() => { restore() })
const loadingMore = ref(false)
const pageError = ref(false)
const countFormat = new Intl.NumberFormat('es', { notation: 'compact' })
const suggestions = ref<ProfileSummary[]>([])
const searchFocused = ref(false)
const searchBox = useTemplateRef<HTMLElement>('searchBox')
const suggestionQuery = computed(() => input.value.trim().replace(/^@\s*/, ''))
watch(suggestionQuery, (value, _, onCleanup) => {
  suggestions.value = []
  if (!value || value === query.value || value.length > 80) return
  const controller = new AbortController()
  const timer = setTimeout(async () => {
    try {
      const result = await $fetch<{ profiles: ProfileSummary[] }>('/api/profiles', {
        query: { q: value }, signal: controller.signal,
      })
      if (!controller.signal.aborted) suggestions.value = result.profiles.slice(0, 5)
    } catch {
      if (!controller.signal.aborted) suggestions.value = []
    }
  }, 250)
  onCleanup(() => { clearTimeout(timer); controller.abort() })
})

function leaveSearch(event: FocusEvent) {
  if (!searchBox.value?.contains(event.relatedTarget as Node | null)) searchFocused.value = false
}

watch(query, value => {
  input.value = value
  loadingMore.value = false
  pageError.value = false
})
watch(() => session.value?.account?.id, () => refresh())

function submitSearch() {
  searchFocused.value = false
  const q = input.value.trim().replace(/^@\s*/, '')
  return navigateTo({ path: '/buscar', query: q ? { q } : {} })
}

function updateFollow(username: string, state: FollowState) {
  if (!data.value) return
  data.value = {
    ...data.value,
    profiles: data.value.profiles.map(profile => profile.username === username ? { ...profile, ...state } : profile),
  }
}

async function loadMore() {
  const cursor = data.value?.nextCursor
  if (!cursor || loadingMore.value) return
  const requestedQuery = query.value
  loadingMore.value = true
  pageError.value = false
  try {
    const page = await $fetch('/api/discover', { query: { q: requestedQuery, cursor } })
    if (query.value !== requestedQuery || data.value?.nextCursor !== cursor) return
    data.value = { ...data.value, posts: [...data.value.posts, ...page.posts], nextCursor: page.nextCursor }
  } catch {
    if (query.value === requestedQuery) pageError.value = true
  } finally {
    if (query.value === requestedQuery) loadingMore.value = false
  }
}
</script>

<template>
  <main id="contenido" class="discovery-page">
    <header class="discovery-header">
      <h1 class="sr-only">{{ query ? `Resultados de ${query}` : 'Explorar' }}</h1>
      <form ref="searchBox" class="discovery-search" role="search" @submit.prevent="submitSearch" @focusout="leaveSearch" @keydown.esc="searchFocused = false">
        <NuxtLink v-if="query" class="app-icon-action" to="/buscar" aria-label="Volver a explorar">
          <ArrowLeft :size="22" aria-hidden="true" />
        </NuxtLink>
        <div class="discovery-input">
          <Search :size="19" aria-hidden="true" />
          <label class="sr-only" for="profile-query">Buscar por nombre, usuario, grupo o descripción</label>
          <input id="profile-query" v-model="input" type="search" maxlength="80" enterkeyhint="search"
            placeholder="Buscar idols, grupos o fotos" autocomplete="off" @focus="searchFocused = true">
        </div>
        <button class="discovery-search-submit" type="submit">Buscar</button>
        <div v-if="searchFocused && suggestions.length" class="search-suggestions">
          <p>Sugerencias de perfiles</p>
          <ul>
            <li v-for="profile in suggestions" :key="profile.username">
              <NuxtLink :to="`/idol/${profile.username}`" class="discovery-profile">
                <ProfileAvatar :src="profile.avatarUrl" />
                <span><strong>@{{ profile.username }}</strong><small>{{ profile.displayName }}</small></span>
              </NuxtLink>
            </li>
          </ul>
        </div>
      </form>
      <nav v-if="query" class="discovery-filters" aria-label="Filtrar resultados">
        <NuxtLink v-for="filter in filters" :key="filter.id"
          :to="{ path: '/buscar', query: { q: query, vista: filter.id === 'todo' ? undefined : filter.id } }"
          :aria-current="activeFilter === filter.id ? 'page' : undefined">{{ filter.label }}</NuxtLink>
      </nav>
    </header>

    <p v-if="status === 'pending'" class="discovery-message" role="status">{{ query ? 'Buscando…' : 'Cargando fotos…' }}</p>
    <div v-else-if="error" class="discovery-message">
      <p role="alert">No se pudo cargar el contenido.</p>
      <button class="share-button" type="button" @click="refresh()">Reintentar</button>
    </div>
    <template v-else-if="data">
      <section v-if="query && activeFilter === 'todo' && data.profiles[0] && data.featuredPhotos.length" class="discovery-feature">
        <NuxtLink :to="`/idol/${data.profiles[0].username}`" class="discovery-profile">
          <ProfileAvatar :src="data.profiles[0].avatarUrl" />
          <span>
            <strong>@{{ data.profiles[0].username }} <OfficialBadge v-if="data.profiles[0].isOfficial" /></strong>
            <small>{{ data.profiles[0].displayName }}</small>
          </span>
        </NuxtLink>
        <p v-if="data.profiles[0].bio">{{ data.profiles[0].bio }}</p>
        <DiscoveryGrid :posts="data.featuredPhotos" prioritize />
      </section>

      <section v-if="query && activeFilter !== 'fotos' && (data.profiles.length || activeFilter === 'perfiles')" class="discovery-results">
        <h2>Perfiles</h2>
        <ul v-if="data.profiles.length" role="list">
          <li v-for="profile in data.profiles" :key="profile.username">
            <NuxtLink :to="`/idol/${profile.username}`" class="discovery-profile">
              <ProfileAvatar :src="profile.avatarUrl" />
              <span>
                <strong>@{{ profile.username }} <OfficialBadge v-if="profile.isOfficial" /></strong>
                <small>{{ profile.displayName }} · {{ countFormat.format(profile.followerCount) }} seguidores</small>
              </span>
            </NuxtLink>
            <FollowButton v-if="session?.account?.username !== profile.username" :key="session?.account?.id ?? 'guest'"
              :username="profile.username" :following="profile.following" @change="updateFollow(profile.username, $event)" />
          </li>
        </ul>
        <p v-else class="discovery-message">No encontramos perfiles para «{{ query }}».</p>
      </section>

      <section v-if="activeFilter !== 'perfiles' && (data.posts.length || activeFilter === 'fotos' || !query)" aria-labelledby="discover-photos">
        <h2 id="discover-photos" :class="query ? 'discovery-section-title' : 'sr-only'">{{ query ? 'Publicaciones' : 'Fotos recientes' }}</h2>
        <DiscoveryGrid v-if="data.posts.length" :posts="data.posts" :prioritize="!data.featuredPhotos.length || activeFilter === 'fotos'" />
        <p v-else class="discovery-message">{{ query ? `No encontramos fotos para «${query}».` : 'Todavía no hay fotos para explorar.' }}</p>
        <div v-if="data.nextCursor" class="feed-pagination">
          <p v-if="pageError" class="account-error" role="alert">No se pudieron cargar más fotos.</p>
          <button class="share-button" type="button" :disabled="loadingMore" @click="loadMore">
            {{ loadingMore ? 'Cargando…' : 'Ver más fotos' }}
          </button>
        </div>
      </section>
      <p v-if="query && activeFilter === 'todo' && !data.profiles.length && !data.posts.length" class="discovery-message">
        No encontramos resultados para «{{ query }}».
      </p>
    </template>
  </main>
</template>
