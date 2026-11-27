<script setup lang="ts">
import { ArrowLeft, Check, Grid3X3, Images, Link2 } from '@lucide/vue'
import type { FollowState, ProfileGallery } from '#shared/types/gallery'

definePageMeta({ key: route => route.path, mobileProfile: true })

const route = useRoute()
const router = useRouter()
const username = String(route.params.username)
const { data: gallery, error } = await useFetch<ProfileGallery>(
  `/api/profiles/${encodeURIComponent(username)}`,
  { key: `profile:${username.toLowerCase()}` },
)

if (!gallery.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 500, fatal: true })
}

const { restore } = usePhotoReturn(gallery)
onMounted(() => { restore() })

const profile = computed(() => gallery.value!.profile)
const { data: session } = await useAccount()
const { data: follows, error: followsError, refresh: refreshFollows } = await useFetch<FollowState>(
  `/api/profiles/${encodeURIComponent(username)}/follow`,
)
watch(() => session.value?.account?.id, () => refreshFollows())
onMounted(() => refreshFollows())
const numberFormat = new Intl.NumberFormat('es')
const isOwnProfile = computed(() => session.value?.account?.id === profile.value.id)
const groupAndRole = computed(() => [profile.value.groupName, profile.value.role].filter(Boolean).join(' · '))

useSeoMeta({
  title: () => `${profile.value.displayName} (@${profile.value.username}) · Idolgram`,
  description: () => profile.value.bio ?? `Galería de ${profile.value.displayName} en Idolgram.`,
  ogTitle: () => `${profile.value.displayName} · Idolgram`,
  ogDescription: () => profile.value.bio ?? `Galería de ${profile.value.displayName} en Idolgram.`,
})

const copied = ref(false)
const moderationPending = ref(false)
const moderationError = ref('')
const shareUrl = ref('')
const shareInput = useTemplateRef<HTMLInputElement>('shareInput')

function goBack(event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const previous = router.options.history.state.back
  if (typeof previous === 'string' && previous.startsWith('/') && !previous.startsWith('//') && !previous.startsWith('/p/')) {
    event.preventDefault()
    router.back()
  }
}

async function copyProfileLink() {
  const url = new URL(route.path, window.location.origin).href
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    shareUrl.value = ''
  } catch {
    shareUrl.value = url
    await nextTick()
    shareInput.value?.focus()
    shareInput.value?.select()
  }
}

async function updateOfficial() {
  moderationPending.value = true
  moderationError.value = ''
  try {
    const result = await $fetch(`/api/profiles/${profile.value.username}/official`, {
      method: 'PUT',
      headers: accountHeaders,
      body: { official: !profile.value.isOfficial },
    })
    gallery.value = { ...gallery.value!, profile: { ...profile.value, isOfficial: result.isOfficial } }
  } catch (cause) {
    moderationError.value = accountErrorMessage(cause, 'No se pudo actualizar el perfil.')
  } finally {
    moderationPending.value = false
  }
}
</script>

<template>
  <main v-if="gallery" id="contenido" class="page-width profile-page public-profile">
    <section class="profile-card" aria-labelledby="profile-title">
      <div class="profile-card-content profile-info">
        <div class="profile-identity">
          <NuxtLink to="/buscar" class="app-icon-action profile-back" aria-label="Volver" @click="goBack">
            <ArrowLeft :size="22" aria-hidden="true" />
          </NuxtLink>
          <h1 id="profile-title" class="profile-title">@{{ profile.username }} <OfficialBadge v-if="profile.isOfficial" /></h1>
          <div v-if="isOwnProfile" class="profile-sign-out"><SignOutButton /></div>
        </div>
        <ProfileAvatar class="profile-avatar" :src="profile.avatarUrl" />
        <div class="profile-summary">
          <p class="profile-name">{{ profile.displayName }}</p>
          <div class="profile-stats">
            <p class="profile-stat"><strong>{{ numberFormat.format(gallery.totalPosts) }}</strong> {{ gallery.totalPosts === 1 ? 'publicación' : 'publicaciones' }}</p>
            <template v-if="follows">
              <NuxtLink class="profile-stat" :to="`/idol/${profile.username}/seguidores`"><strong>{{ numberFormat.format(follows.followerCount) }}</strong> seguidores</NuxtLink>
              <NuxtLink class="profile-stat" :to="`/idol/${profile.username}/seguidos`"><strong>{{ numberFormat.format(follows.followingCount) }}</strong> seguidos</NuxtLink>
            </template>
          </div>
        </div>
        <div v-if="groupAndRole || profile.bio" class="profile-about">
          <p v-if="groupAndRole" class="profile-role">{{ groupAndRole }}</p>
          <p v-if="profile.bio" class="profile-bio">{{ profile.bio }}</p>
        </div>
        <div class="profile-controls">
          <div class="profile-actions">
            <NuxtLink v-if="isOwnProfile" to="/ajustes/perfil" class="share-button">Editar perfil</NuxtLink>
            <FollowButton v-else-if="follows" :username="profile.username" :following="follows.following" @change="follows = $event" />
            <button v-else-if="followsError" class="share-button" type="button" @click="refreshFollows()">Reintentar seguimiento</button>
            <button v-if="session?.canModerate" class="share-button" type="button" :disabled="moderationPending" @click="updateOfficial">
              {{ profile.isOfficial ? 'Quitar identificación oficial' : 'Identificar como oficial' }}
            </button>
            <button class="share-button" type="button" @click="copyProfileLink">
              <Check v-if="copied" :size="17" aria-hidden="true" />
              <Link2 v-else :size="17" aria-hidden="true" />
              {{ copied ? 'Enlace copiado' : 'Compartir perfil' }}
            </button>
            <span class="sr-only" role="status">{{ copied ? 'Enlace del perfil copiado.' : '' }}</span>
            <input
              v-if="shareUrl"
              ref="shareInput"
              class="share-input"
              type="url"
              :value="shareUrl"
              aria-label="Enlace del perfil"
              readonly
            >
          </div>
          <p v-if="moderationError" class="account-error" role="alert">{{ moderationError }}</p>
        </div>
      </div>
    </section>

    <section class="gallery-section" aria-labelledby="gallery-title">
      <div class="gallery-heading">
        <h2 id="gallery-title"><Grid3X3 :size="20" :stroke-width="1.8" aria-hidden="true" /> Publicaciones</h2>
      </div>
      <ul v-if="gallery.posts.length" class="photo-grid" role="list">
        <li v-for="(post, index) in gallery.posts" :key="post.id">
          <NuxtLink :to="`/p/${post.id}`" class="photo-tile" :prefetch="false">
            <img
              :src="post.thumbnailUrl"
              :alt="post.altText"
              width="340"
              height="340"
              :loading="index < 3 ? 'eager' : 'lazy'"
              :fetchpriority="index === 0 ? 'high' : undefined"
              decoding="async"
            >
            <span v-if="post.caption" class="photo-caption" aria-hidden="true">{{ post.caption }}</span>
            <span v-if="post.photos.length > 1" class="photo-tile-collection">
              <Images :size="16" aria-hidden="true" />
              <span class="sr-only">{{ post.photos.length }} fotos</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
      <p v-else class="empty-gallery">Este perfil todavía no tiene publicaciones.</p>
    </section>
  </main>
</template>
