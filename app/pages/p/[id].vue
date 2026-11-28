<script setup lang="ts">
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronUp, X } from '@lucide/vue'
import type { PostDetail, ProfileGallery } from '#shared/types/gallery'

definePageMeta({ key: route => route.path, mobileViewer: true })

const route = useRoute()
const id = String(route.params.id)
const { data: detail, error } = await useFetch<PostDetail>(`/api/posts/${encodeURIComponent(id)}`, { key: `post:${id}` })

if (!detail.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 500, fatal: true })
}

const { data: gallery } = await useFetch<ProfileGallery>(
  `/api/profiles/${encodeURIComponent(detail.value.profile.username)}`,
  { key: `profile:${detail.value.profile.username}` },
)
const router = useRouter()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const actionsTarget = useTemplateRef<HTMLElement>('actionsTarget')
const profilePath = computed(() => `/idol/${detail.value!.profile.username}`)
const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' })
const dateLabel = computed(() => dateFormat.format(new Date(detail.value!.post.publishedAt)))
const initialPhoto = typeof route.query.foto === 'string' ? route.query.foto : undefined
const activeIndex = ref(Math.max(0, detail.value.post.photos.findIndex(photo => photo.imageUrl === initialPhoto)))
const activePhoto = computed(() => detail.value!.post.photos[activeIndex.value] ?? detail.value!.post)

const fromHome = route.query.origen === 'inicio'
const fromDiscovery = route.query.origen === 'buscar'
const returnTo = computed(() => {
  if (fromHome) return { path: '/' }
  if (fromDiscovery) return { path: '/buscar', query: { q: route.query.q, vista: route.query.vista } }
  if (route.query.origen === 'recibidos') return { path: '/recibidos' }
  return { path: profilePath.value }
})

const desktop = ref(false)
const collection = computed(() => {
  const posts = gallery.value?.posts
  return posts?.some(post => post.id === id) ? posts : [detail.value!.post]
})
const selectedIndex = collection.value.findIndex(post => post.id === id)
const batchSize = 8
const range = reactive({ start: selectedIndex, end: selectedIndex + batchSize })
const visiblePosts = computed(() => collection.value.slice(range.start, range.end))
const previousPost = computed(() => collection.value[selectedIndex - 1])
const nextPost = computed(() => collection.value[selectedIndex + 1])

function changePost(postId: string) {
  void router.replace({ path: `/p/${postId}`, query: { ...route.query, comentarios: undefined, foto: undefined } })
}

function handleKeys(event: KeyboardEvent) {
  if (!desktop.value || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, .post-carousel, .photo-share-dialog, [contenteditable="true"]')) return
  if (event.key === 'ArrowLeft' && previousPost.value) changePost(previousPost.value.id)
  if (event.key === 'ArrowRight' && nextPost.value) changePost(nextPost.value.id)
}

const loadTrigger = useTemplateRef<HTMLElement>('loadTrigger')
const earlierTrigger = useTemplateRef<HTMLElement>('earlierTrigger')
const loadingEarlier = ref(false)
let viewport: MediaQueryList | undefined

function closePhoto(event?: MouseEvent) {
  if (event && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return
  event?.preventDefault()
  const previous = router.options.history.state.back
  if (previous === router.resolve(returnTo.value).fullPath) router.back()
  else void router.push(returnTo.value)
}

function closeOnBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) closePhoto()
}

function afterDelete(deletedId = id) {
  const previousCount = collection.value.length
  if (gallery.value) {
    const posts = gallery.value.posts.filter(post => post.id !== deletedId)
    gallery.value = { ...gallery.value, posts, totalPosts: posts.length }
  }
  if (deletedId === id) {
    clearNuxtData(`profile:${detail.value!.profile.username}`)
    void router.replace(returnTo.value)
  } else if (collection.value.length < previousCount) {
    range.end--
  }
}

async function showEarlier() {
  const previous = collection.value[range.start - 1]
  if (!previous) return
  range.start = Math.max(0, range.start - batchSize)
  await nextTick()
  const card = document.getElementById(`foto-${previous.id}`)
  card?.focus({ preventScroll: true })
  card?.scrollIntoView({ block: 'start', behavior: 'instant' })
}

function syncViewport() {
  desktop.value = viewport?.matches ?? false
}

onMounted(() => {
  window.addEventListener('keydown', handleKeys)
  viewport = window.matchMedia('(min-width: 721px) and (min-height: 600px)')
  syncViewport()
  viewport.addEventListener('change', syncViewport)
})
onBeforeUnmount(() => {
  viewport?.removeEventListener('change', syncViewport)
  window.removeEventListener('keydown', handleKeys)
})

watch(desktop, () => {
  if (desktop.value && dialog.value && !dialog.value.open) dialog.value.showModal()
}, { flush: 'post' })

watch(earlierTrigger, (el, _, onCleanup) => {
  if (!el || !('IntersectionObserver' in window)) return
  const observer = new IntersectionObserver(async ([entry]) => {
    if (!entry?.isIntersecting || loadingEarlier.value || range.start <= 0) return
    loadingEarlier.value = true
    const anchor = document.getElementById(`foto-${collection.value[range.start]?.id}`)
    const top = anchor?.getBoundingClientRect().top ?? 0
    range.start = Math.max(0, range.start - batchSize)
    await nextTick()
    if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - top)
    loadingEarlier.value = false
  }, { rootMargin: '120px 0px' })
  observer.observe(el)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

watch(loadTrigger, (el, _, onCleanup) => {
  if (!el || !('IntersectionObserver' in window)) return
  const observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) range.end += batchSize
  }, { rootMargin: '360px 0px' })
  observer.observe(el)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

useSeoMeta({
  title: () => `Foto de ${detail.value!.profile.displayName} · Idolgram`,
  description: () => detail.value!.post.caption ?? detail.value!.post.altText,
})
</script>

<template>
  <main v-if="detail" id="contenido">
    <section v-if="!desktop" class="mobile-photo-stream" aria-labelledby="mobile-photo-title">
      <header class="mobile-photo-toolbar">
        <NuxtLink :to="returnTo" class="app-icon-action" aria-label="Volver" @click="closePhoto">
          <ArrowLeft :size="22" aria-hidden="true" />
        </NuxtLink>
        <div>
          <h1 id="mobile-photo-title">Publicaciones</h1>
          <NuxtLink :to="profilePath">@{{ detail.profile.username }}</NuxtLink>
        </div>
        <button v-if="range.start > 0" class="app-icon-action" type="button"
          aria-label="Ver fotos anteriores" @click="showEarlier">
          <ChevronUp :size="22" aria-hidden="true" />
        </button>
      </header>
      <div v-if="range.start > 0" ref="earlierTrigger" class="photo-stream-more"><button class="account-text-button" type="button" @click="showEarlier">Ver fotos anteriores</button></div>
      <MobilePhotoCard v-for="post in visiblePosts" :key="post.id" :post="post" :author="detail.profile"
        :selected="post.id === id" :initial-photo="post.id === id ? initialPhoto : undefined"
        :open-comments="post.id === id && route.query.comentarios === '1'" @deleted="afterDelete" />
      <div v-if="range.end < collection.length" ref="loadTrigger" class="photo-stream-more">
        <button class="share-button" type="button" @click="range.end += batchSize">Ver más fotos</button>
      </div>
    </section>
    <div v-if="desktop" class="page-width profile-page photo-background" aria-hidden="true" inert>
      <div class="profile-card-content">
        <ProfileAvatar class="profile-avatar" :src="detail.profile.avatarUrl" />
        <div class="profile-info">
          <h2>@{{ detail.profile.username }}</h2>
          <p v-if="gallery" class="profile-stat"><strong>{{ gallery.totalPosts }}</strong> publicaciones</p>
          <p class="profile-name">{{ detail.profile.displayName }}</p>
          <p class="profile-role">{{ [detail.profile.groupName, detail.profile.role].filter(Boolean).join(' · ') }}</p>
          <p class="profile-bio">{{ detail.profile.bio }}</p>
        </div>
      </div>
      <div v-if="gallery" class="gallery-section">
        <div class="gallery-heading"><h2>Publicaciones</h2></div>
        <div class="photo-grid">
          <div v-for="post in gallery.posts" :key="post.id" class="photo-tile">
            <img :src="post.thumbnailUrl" alt="" width="340" height="340" loading="lazy">
          </div>
        </div>
      </div>
    </div>

    <dialog v-if="desktop" ref="dialog" class="photo-dialog" aria-labelledby="photo-author" @cancel.self.prevent="closePhoto()" @click="closeOnBackdrop">
      <button class="photo-close" type="button" aria-label="Cerrar publicación" @click="closePhoto()">
        <X :size="25" aria-hidden="true" />
      </button>
      <button v-if="previousPost" type="button" class="photo-nav photo-nav--previous" aria-label="Publicación anterior" @click="changePost(previousPost.id)">
        <ChevronLeft :size="24" aria-hidden="true" />
      </button>
      <button v-if="nextPost" type="button" class="photo-nav photo-nav--next" aria-label="Publicación siguiente" @click="changePost(nextPost.id)">
        <ChevronRight :size="24" aria-hidden="true" />
      </button>
      <article class="photo-modal-card">
        <div class="photo-modal-media">
          <PostPhotoCarousel v-model:active-index="activeIndex" :photos="detail.post.photos" class="photo-modal-image" eager />
          <div ref="actionsTarget" class="photo-modal-actions" />
        </div>
        <div class="photo-modal-info">
          <NuxtLink :to="profilePath" class="photo-modal-author">
            <ProfileAvatar :src="detail.profile.avatarUrl" />
            <span>
              <strong id="photo-author">{{ detail.profile.displayName }}</strong>
              <OfficialBadge v-if="detail.profile.isOfficial" />
              <span class="photo-modal-handle">@{{ detail.profile.username }}</span>
            </span>
          </NuxtLink>
          <div class="photo-modal-body">
            <p v-if="detail.post.caption" class="photo-modal-caption">{{ detail.post.caption }}</p>
            <time :datetime="detail.post.publishedAt">{{ dateLabel }}</time>
            <PostInteractions :post-id="detail.post.id" :author-id="detail.profile.id" :photo="activePhoto"
              :actions-target="actionsTarget" @deleted="afterDelete()" />
          </div>
        </div>
      </article>
    </dialog>
  </main>
</template>
