<script setup lang="ts">
import { Compass, Heart, MessageCircle } from '@lucide/vue'
import type { FeedPost, HomeFeed } from '#shared/types/gallery'

definePageMeta({ homeFeed: true })
useSeoMeta({ title: 'Inicio · Idolgram' })

const { data: session } = await useAccount()
const { data: feed, error: feedError, pending: loading, refresh } = await useFetch<HomeFeed>('/api/feed')
const busyLikes = reactive(new Set<string>())
const likeErrors = reactive(new Set<string>())
const loadingMore = ref(false)
const paginationError = ref(false)
const formatDate = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' })
const formatCount = new Intl.NumberFormat('es')
const activePhotos = reactive<Record<string, number>>({})

const { restore } = usePhotoReturn(feed)
onMounted(async () => { if (!await restore()) await refresh() })
watch(() => session.value?.account?.id, () => { refresh() })
let unsubscribe: (() => void) | undefined
onMounted(() => {
  unsubscribe = useNuxtApp().$liveUpdates({
    reconnect: () => { void refresh() },
    update(event) {
      const current = feed.value
      if (!current?.posts.some(post => post.id === event.postId)) return
      feed.value = {
        ...current,
        posts: current.posts.map(post => {
          if (post.id !== event.postId) return post
          return event.type === 'like'
            ? { ...post, likeCount: event.likeCount }
            : { ...post, commentCount: event.commentCount }
        }),
      }
    },
  })
})
onBeforeUnmount(() => unsubscribe?.())

function postLink(post: FeedPost, comments = false) {
  return { path: `/p/${post.id}`, query: { origen: 'inicio', comentarios: comments ? '1' : undefined } }
}

async function toggleLike(post: FeedPost) {
  if (busyLikes.has(post.id)) return
  busyLikes.add(post.id)
  likeErrors.delete(post.id)
  try {
    const state = await $fetch(`/api/posts/${post.id}/like`, {
      method: 'PUT',
      headers: accountHeaders,
      body: { liked: !post.liked },
    })
    const current = feed.value
    if (current) feed.value = { ...current, posts: current.posts.map(item => item.id === post.id ? { ...item, ...state } : item) }
  } catch {
    likeErrors.add(post.id)
  } finally {
    busyLikes.delete(post.id)
  }
}

async function loadMore() {
  const cursor = feed.value?.nextCursor
  if (!cursor || loadingMore.value) return
  loadingMore.value = true
  paginationError.value = false
  try {
    const page = await $fetch<HomeFeed>('/api/feed', { query: { cursor } })
    const current = feed.value
    if (current) feed.value = { ...current, posts: [...current.posts, ...page.posts], nextCursor: page.nextCursor }
  } catch {
    paginationError.value = true
  } finally {
    loadingMore.value = false
  }
}
</script>

<template>
  <main id="contenido" class="feed-home">
    <div class="feed-main">
      <section class="feed-discovery" aria-labelledby="feed-discovery-title">
        <h2 id="feed-discovery-title">En escena</h2>
        <ul class="feed-profile-strip" role="list">
          <li v-if="session?.account">
            <NuxtLink :to="`/idol/${session.account.username}`">
              <ProfileAvatar :src="session.account.avatarUrl" />
              <span>Mi perfil</span>
            </NuxtLink>
          </li>
          <li v-for="profile in feed?.activeProfiles.filter(profile => profile.username !== session?.account?.username)" :key="profile.username">
            <NuxtLink :to="`/idol/${profile.username}`" :title="profile.displayName">
              <ProfileAvatar :src="profile.avatarUrl" />
              <span>@{{ profile.username }}</span>
            </NuxtLink>
          </li>
          <li>
            <NuxtLink to="/buscar">
              <span class="avatar-frame feed-explore-icon"><Compass :size="25" aria-hidden="true" /></span>
              <span>Explorar</span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section class="feed-timeline" aria-labelledby="feed-title">
        <h1 id="feed-title">{{ session?.account ? 'Publicaciones de tus seguidos' : 'Publicaciones recientes' }}</h1>
        <div v-if="feedError" class="feed-empty">
          <p role="alert">No se pudo cargar el inicio.</p>
          <button class="share-button" type="button" :disabled="loading" @click="refresh()">Reintentar</button>
        </div>
        <div v-else-if="!feed?.posts.length" class="feed-empty">
          <p>{{ session?.account ? 'Sigue a tus idols para ver sus fotos aquí.' : 'Aún no hay publicaciones.' }}</p>
          <NuxtLink v-if="session?.account" to="/publicar" class="share-button">Publicar foto</NuxtLink>
          <NuxtLink v-else to="/cuenta" class="share-button">Iniciar sesión</NuxtLink>
          <NuxtLink to="/buscar" class="feed-text-link">Buscar perfiles</NuxtLink>
        </div>
        <template v-else>
          <article v-for="(post, index) in feed.posts" :key="post.id" class="feed-post">
            <header class="feed-post-header">
              <NuxtLink :to="`/idol/${post.author.username}`" class="feed-person">
                <ProfileAvatar :src="post.author.avatarUrl" />
                <span class="feed-person-text">
                  <strong>@{{ post.author.username }}</strong>
                  <OfficialBadge v-if="post.author.isOfficial" />
                </span>
              </NuxtLink>
            </header>
            <PostPhotoCarousel v-model:active-index="activePhotos[post.id]" :photos="post.photos"
              :to="postLink(post)" :eager="index === 0" class="feed-photo" />
            <div class="feed-post-details">
              <div class="post-action-row" role="group" aria-label="Acciones de la publicación">
                <button
                  v-if="session?.account" type="button" class="post-action"
                  :disabled="busyLikes.has(post.id)" :aria-pressed="post.liked"
                  :aria-label="`Me gusta, ${formatCount.format(post.likeCount)}`" @click="toggleLike(post)"
                >
                  <Heart :size="22" :fill="post.liked ? 'currentColor' : 'none'" aria-hidden="true" />
                  <span>{{ formatCount.format(post.likeCount) }}</span>
                </button>
                <NuxtLink v-else :to="postLink(post)" class="post-action"
                  :aria-label="`${formatCount.format(post.likeCount)} Me gusta`" :prefetch="false">
                  <Heart :size="22" aria-hidden="true" />
                  <span>{{ formatCount.format(post.likeCount) }}</span>
                </NuxtLink>
                <NuxtLink :to="postLink(post, true)" class="post-action" :aria-label="`Comentarios, ${formatCount.format(post.commentCount)}`" :prefetch="false">
                  <MessageCircle :size="22" aria-hidden="true" />
                  <span>{{ formatCount.format(post.commentCount) }}</span>
                </NuxtLink>
                <PostPhotoShare :post-id="post.id" :photo="post.photos[activePhotos[post.id] ?? 0] ?? post"
                  :signed-in="Boolean(session?.account)" />
              </div>
              <p v-if="post.caption" class="feed-caption">{{ post.caption }}</p>
              <time class="feed-post-time" :datetime="post.publishedAt">{{ formatDate.format(new Date(post.publishedAt)) }}</time>
              <p v-if="likeErrors.has(post.id)" class="account-error" role="alert">No se pudo actualizar el Me gusta.</p>
            </div>
          </article>
          <div v-if="feed.nextCursor" class="feed-pagination">
            <p v-if="paginationError" class="account-error" role="alert">No se pudieron cargar más publicaciones.</p>
            <button type="button" class="share-button" :disabled="loadingMore" @click="loadMore">
              {{ loadingMore ? 'Cargando…' : 'Ver más publicaciones' }}
            </button>
          </div>
        </template>
      </section>
    </div>

    <aside v-if="feed?.suggestions.length" class="feed-suggestions" aria-labelledby="feed-suggestions-title">
      <div class="feed-suggestions-heading">
        <h2 id="feed-suggestions-title">Sugerencias de perfiles</h2>
        <NuxtLink to="/buscar" class="feed-text-link">Buscar</NuxtLink>
      </div>
      <ul>
        <li v-for="profile in feed.suggestions" :key="profile.username" class="feed-suggestion">
          <NuxtLink :to="`/idol/${profile.username}`" class="feed-person">
            <ProfileAvatar :src="profile.avatarUrl" />
            <span class="feed-person-text">
              <strong>{{ profile.displayName }}</strong>
              <OfficialBadge v-if="profile.isOfficial" />
              <small>@{{ profile.username }}</small>
            </span>
          </NuxtLink>
          <FollowButton :username="profile.username" :following="false" @change="refresh()" />
        </li>
      </ul>
    </aside>
  </main>
</template>
