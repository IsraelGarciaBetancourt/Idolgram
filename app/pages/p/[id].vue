<script setup lang="ts">
import { X } from '@lucide/vue'
import type { PostDetail, ProfileGallery } from '#shared/types/gallery'

definePageMeta({ key: route => route.path })

const route = useRoute()
const id = String(route.params.id)
const fromHome = route.query.origen === 'inicio'
const { data: detail, error } = await useFetch<PostDetail>(`/api/posts/${encodeURIComponent(id)}`)

if (!detail.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 500, fatal: true })
}

const { data: gallery } = await useFetch<ProfileGallery>(
  `/api/profiles/${encodeURIComponent(detail.value.profile.username)}`,
  { key: `profile:${detail.value.profile.username}` },
)
const router = useRouter()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const profilePath = computed(() => `/idol/${detail.value!.profile.username}`)
const dateFormat = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' })
const dateLabel = computed(() => dateFormat.format(new Date(detail.value!.post.publishedAt)))

function closePhoto() {
  if (fromHome && router.options.history.state.back === '/') router.back()
  else void router.push(fromHome ? '/' : profilePath.value)
}

function closeOnBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) closePhoto()
}

function afterDelete() {
  const username = detail.value!.profile.username
  clearNuxtData(`profile:${username}`)
  void router.replace(fromHome ? '/' : profilePath.value)
}

onMounted(() => {
  dialog.value?.showModal()
})

useSeoMeta({
  title: () => `Foto de ${detail.value!.profile.displayName} · Idolgram`,
  description: () => detail.value!.post.caption ?? detail.value!.post.altText,
})
</script>

<template>
  <main v-if="detail" id="contenido">
    <div class="page-width profile-page photo-background" aria-hidden="true" inert>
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
            <img :src="post.thumbnailUrl" alt="" width="340" height="340">
          </div>
        </div>
      </div>
    </div>

    <dialog ref="dialog" class="photo-dialog" aria-labelledby="photo-author" @cancel.prevent="closePhoto" @click="closeOnBackdrop">
      <button class="photo-close" type="button" :aria-label="fromHome ? 'Cerrar foto y volver al inicio' : 'Cerrar foto y volver al perfil'" @click="closePhoto">
        <X :size="25" aria-hidden="true" />
      </button>
      <article class="photo-modal-card">
        <figure class="photo-modal-image">
          <img :src="detail.post.imageUrl" :alt="detail.post.altText" fetchpriority="high">
        </figure>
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
            <PostInteractions :post-id="detail.post.id" @deleted="afterDelete" />
          </div>
        </div>
      </article>
    </dialog>
  </main>
</template>
