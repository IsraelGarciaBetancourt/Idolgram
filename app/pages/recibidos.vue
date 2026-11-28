<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import type { ReceivedPhotosPage } from '#shared/types/photo-share'

useSeoMeta({ title: 'Fotos recibidas · Idolgram' })
if (import.meta.server) useResponseHeader('Cache-Control').value = 'private, no-store'
const { data: session } = await useAccount()
const account = session.value?.account
if (!account) await navigateTo({ path: '/cuenta', query: { recibidos: '1' } })

const { data: inbox, error, status, refresh } = await useFetch<ReceivedPhotosPage>('/api/photo-shares', {
  key: `photo-inbox:${account?.id ?? 'guest'}`,
  immediate: Boolean(account),
})
const loadingMore = ref(false)
const moreError = ref('')
const dates = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' })

async function loadMore() {
  const before = inbox.value?.nextBefore
  if (!before || loadingMore.value) return
  loadingMore.value = true
  moreError.value = ''
  try {
    const page = await $fetch('/api/photo-shares', { query: { before } })
    if (inbox.value?.nextBefore === before) {
      inbox.value = { shares: [...inbox.value.shares, ...page.shares], nextBefore: page.nextBefore }
    }
  } catch (cause) {
    moreError.value = accountErrorMessage(cause, 'No se pudieron cargar más fotos.')
  } finally {
    loadingMore.value = false
  }
}
</script>

<template>
  <main v-if="account" id="contenido" class="account-page photo-inbox">
    <h1>Fotos recibidas</h1>
    <p v-if="status === 'pending'" role="status">Cargando fotos…</p>
    <div v-else-if="error">
      <p class="account-error" role="alert">No se pudieron cargar tus fotos recibidas.</p>
      <button type="button" class="share-button" @click="refresh()">Reintentar</button>
    </div>
    <p v-else-if="!inbox?.shares.length" class="photo-inbox-empty">Aún no te han enviado fotos.</p>
    <template v-else>
      <ul class="photo-inbox-list">
        <li v-for="share in inbox.shares" :key="share.id">
          <div class="photo-inbox-sender">
            <NuxtLink :to="`/idol/${share.senderUsername}`">
              <ProfileAvatar :src="share.senderAvatarUrl" />
              <strong>@{{ share.senderUsername }}</strong>
            </NuxtLink>
            <time :datetime="share.createdAt">{{ dates.format(new Date(share.createdAt)) }}</time>
          </div>
          <NuxtLink v-if="share.photo" class="photo-inbox-link"
            :to="{ path: `/p/${share.postId}`, query: { origen: 'recibidos', foto: share.photo.imageUrl } }" :prefetch="false">
            <img :src="share.photo.thumbnailUrl" :alt="share.photo.altText" width="56" height="56" loading="lazy">
            <span>Abrir foto</span>
            <ChevronRight :size="18" aria-hidden="true" />
          </NuxtLink>
          <p v-else class="photo-inbox-empty">Esta foto ya no está disponible.</p>
        </li>
      </ul>
      <p v-if="moreError" class="account-error" role="alert">{{ moreError }}</p>
      <button v-if="inbox.nextBefore" type="button" class="share-button" :disabled="loadingMore" @click="loadMore">
        {{ loadingMore ? 'Cargando…' : 'Ver más fotos' }}
      </button>
    </template>
  </main>
</template>

<style scoped>
.photo-inbox-list { display: grid; gap: 10px; padding: 0; margin: 0 0 16px; list-style: none; }
.photo-inbox-list li { padding: 10px 12px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); }
.photo-inbox-sender { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; }
.photo-inbox-sender a { display: flex; min-block-size: 44px; align-items: center; gap: 8px; overflow-wrap: anywhere; }
.photo-inbox-sender a:hover { color: var(--lilac); }
.photo-inbox-sender .avatar-frame { width: 28px; height: 28px; }
.photo-inbox-sender time, .photo-inbox-empty { color: var(--muted); font-size: .875rem; }
.photo-inbox-link { display: flex; align-items: center; gap: 10px; margin-top: 5px; font-weight: 700; }
.photo-inbox-link:hover { color: var(--lime); }
.photo-inbox-link img { object-fit: cover; border-radius: 8px; }
.photo-inbox-link svg { flex: none; margin-inline-start: auto; }
</style>
