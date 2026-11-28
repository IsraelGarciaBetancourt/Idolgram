<script setup lang="ts">
import { Download, Link2, Send, Share2, X } from '@lucide/vue'
import type { PostPhoto } from '#shared/types/gallery'
import type { ShareRecipient } from '#shared/types/photo-share'

const props = defineProps<{ postId: string, photo: PostPhoto, signedIn: boolean }>()
const router = useRouter()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const closeButton = useTemplateRef<HTMLButtonElement>('closeButton')
const recipientInput = useTemplateRef<HTMLInputElement>('recipientInput')
const linkInput = useTemplateRef<HTMLInputElement>('linkInput')
const titleId = useId()
const query = ref('')
const selectedPhoto = shallowRef<PostPhoto>()
const shareLink = ref('')
const sharing = ref(false)
const retryData = shallowRef<ShareData>()
const copyStatus = ref('')
const manualCopy = ref(false)
const recipientsOpen = ref(false)
const recipients = ref<ShareRecipient[]>([])
const loading = ref(false)
const sendingTo = ref('')
const sentTo = ref('')
const searchError = ref('')
const sendError = ref('')
const requests = new Map<string, string>()
let searchRequest: AbortController | undefined
let photoRequest: AbortController | undefined

async function sharePhoto() {
  if (sharing.value) return
  if (sendingTo.value) {
    dialog.value?.showModal()
    return
  }

  const photo = props.photo
  const { href } = router.resolve({ path: `/p/${props.postId}`, query: { foto: photo.imageUrl } })
  const url = new URL(href, window.location.href).href
  if (!navigator.share) {
    await openOptions(photo, url)
    return
  }

  sharing.value = true
  const controller = new AbortController()
  photoRequest = controller
  let data: ShareData = { url }
  try {
    data = await prepareShare(photo, url, controller.signal)
    if (controller.signal.aborted) return
    if (navigator.userActivation?.isActive === false) {
      await openOptions(photo, url, data)
      return
    }
    await navigator.share(data)
  } catch (cause) {
    if (!controller.signal.aborted && !(cause instanceof DOMException && cause.name === 'AbortError')) {
      const retry = cause instanceof DOMException && cause.name === 'NotAllowedError'
      await openOptions(photo, url, retry ? data : undefined)
    }
  } finally {
    sharing.value = false
    photoRequest = undefined
  }
}

async function prepareShare(photo: PostPhoto, url: string, signal: AbortSignal): Promise<ShareData> {
  if (navigator.canShare) {
    try {
      const response = await fetch(photo.imageUrl, { signal })
      if (response.ok) {
        const blob = await response.blob()
        const files = [new File([blob], 'foto-idolgram.webp', { type: blob.type })]
        if (navigator.canShare({ files })) return { files }
      }
    } catch {
      // El enlace abre la foto seleccionada aunque falle la descarga del archivo.
    }
  }
  return { url }
}

async function openOptions(photo: PostPhoto, url: string, data?: ShareData) {
  selectedPhoto.value = photo
  shareLink.value = url
  retryData.value = data
  copyStatus.value = ''
  manualCopy.value = false
  recipientsOpen.value = false
  query.value = ''
  recipients.value = []
  loading.value = false
  searchError.value = ''
  sentTo.value = ''
  sendError.value = ''
  requests.clear()
  await nextTick()
  dialog.value?.showModal()
}

async function shareWithApps() {
  const data = retryData.value
  if (!data || sharing.value) return
  sharing.value = true
  try {
    await navigator.share(data)
    dialog.value?.close()
  } catch (cause) {
    if (!(cause instanceof DOMException && cause.name === 'AbortError')) {
      retryData.value = undefined
      closeButton.value?.focus()
    }
  } finally {
    sharing.value = false
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareLink.value)
    manualCopy.value = false
    copyStatus.value = 'Enlace copiado.'
  } catch {
    manualCopy.value = true
    copyStatus.value = 'Selecciona y copia el enlace.'
    await nextTick()
    linkInput.value?.focus()
    linkInput.value?.select()
  }
}

function copyOnClick() {
  if (!('commandForElement' in HTMLButtonElement.prototype)) void copyLink()
}

async function openRecipients() {
  recipientsOpen.value = true
  await nextTick()
  recipientInput.value?.focus()
  await findRecipients()
}

async function findRecipients() {
  searchRequest?.abort()
  const controller = new AbortController()
  searchRequest = controller
  loading.value = true
  searchError.value = ''
  sendError.value = ''
  try {
    const result = await $fetch('/api/photo-shares/recipients', {
      query: { q: query.value.trim() },
      signal: controller.signal,
    })
    if (!controller.signal.aborted) recipients.value = result.recipients
  } catch (cause) {
    if (!controller.signal.aborted) searchError.value = accountErrorMessage(cause, 'No se pudieron buscar destinatarios.')
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

async function send(username: string) {
  if (sendingTo.value || !selectedPhoto.value) return
  sendingTo.value = username
  sendError.value = ''
  let requestId = requests.get(username)
  if (!requestId) {
    requestId = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
    requests.set(username, requestId)
  }

  try {
    const shareUrl: string = `/api/posts/${encodeURIComponent(props.postId)}/share`
    await $fetch(shareUrl, {
      method: 'POST',
      headers: accountHeaders,
      body: { photoUrl: selectedPhoto.value.imageUrl, username, requestId },
    })
    sentTo.value = username
    await nextTick()
    if (dialog.value?.open) closeButton.value?.focus()
  } catch (cause) {
    sendError.value = accountErrorMessage(cause, 'No se pudo enviar la foto. Inténtalo de nuevo.')
  } finally {
    sendingTo.value = ''
  }
}

function close() {
  searchRequest?.abort()
  retryData.value = undefined
}

onBeforeUnmount(() => {
  searchRequest?.abort()
  photoRequest?.abort()
})
</script>

<template>
  <button type="button" class="post-action post-action--send" aria-label="Enviar esta foto"
    aria-haspopup="dialog" :aria-disabled="sharing || undefined" @click="sharePhoto">
    <Send :size="22" aria-hidden="true" />
    <span>{{ sharing ? 'Preparando…' : 'Enviar' }}</span>
  </button>

  <dialog ref="dialog" class="photo-share-dialog" :aria-labelledby="titleId" @close="close">
    <div v-if="selectedPhoto" class="photo-share-content">
      <div class="photo-share-heading">
        <h1 :id="titleId">Compartir foto</h1>
        <form method="dialog">
          <button ref="closeButton" type="submit" class="post-action" aria-label="Cerrar">
            <X :size="22" aria-hidden="true" />
          </button>
        </form>
      </div>
      <img class="photo-share-preview" :src="selectedPhoto.thumbnailUrl" :alt="selectedPhoto.altText" width="64" height="64">
      <div>
        <div class="photo-share-options">
          <button v-if="retryData" type="button" class="share-button" :aria-disabled="sharing || undefined"
            autofocus @click="shareWithApps">
            <Share2 :size="18" aria-hidden="true" /> Compartir con otras apps
          </button>
          <button type="button" class="share-button" command="--copy" :commandfor="`${titleId}-link`"
            :autofocus="!retryData" @click="copyOnClick">
            <Link2 :size="18" aria-hidden="true" /> Copiar enlace
          </button>
          <a class="share-button" :href="selectedPhoto.imageUrl" download="foto-idolgram.webp">
            <Download :size="18" aria-hidden="true" /> Descargar foto
          </a>
        </div>
        <p class="photo-share-status photo-share-copy-status" role="status">{{ copyStatus }}</p>
        <input v-show="manualCopy" :id="`${titleId}-link`" ref="linkInput" class="photo-share-link"
          type="url" :value="shareLink" readonly aria-label="Enlace de la foto" @command="copyLink">
      </div>
      <button v-if="signedIn && !recipientsOpen" type="button" class="account-text-button photo-share-internal"
        @click="openRecipients">
        Enviar en Idolgram
      </button>
      <p v-if="sentTo" class="photo-share-status" role="status">Foto enviada a @{{ sentTo }}.</p>
      <template v-else-if="recipientsOpen">
        <form class="photo-share-search" role="search" @submit.prevent="findRecipients">
          <label class="sr-only" :for="`${titleId}-search`">Buscar por nombre o usuario</label>
          <input :id="`${titleId}-search`" ref="recipientInput" v-model="query" type="search" maxlength="80" autocomplete="off"
            placeholder="Nombre o usuario" :disabled="Boolean(sendingTo)">
          <button class="share-button" type="submit" :disabled="Boolean(sendingTo)">Buscar</button>
        </form>
        <p v-if="loading" class="photo-share-status" role="status">Buscando cuentas…</p>
        <p v-else-if="searchError" class="account-error" role="alert">{{ searchError }}</p>
        <ul v-else-if="recipients.length" class="photo-share-recipients">
          <li v-for="recipient in recipients" :key="recipient.username">
            <ProfileAvatar :src="recipient.avatarUrl" />
            <span><strong>{{ recipient.displayName }}</strong><small>@{{ recipient.username }}</small></span>
            <button type="button" class="share-button" :aria-label="`Enviar foto a @${recipient.username}`"
              :disabled="Boolean(sendingTo)" @click="send(recipient.username)">
              {{ sendingTo === recipient.username ? 'Enviando…' : 'Enviar' }}
            </button>
          </li>
        </ul>
        <p v-else class="photo-share-status" role="status">No hay cuentas disponibles para este envío.</p>
        <p v-if="sendError" class="account-error" role="alert">{{ sendError }}</p>
      </template>
    </div>
  </dialog>
</template>

<style scoped>
.photo-share-dialog {
  position: fixed;
  inset: 0;
  width: min(420px, calc(100% - 24px));
  block-size: fit-content;
  max-block-size: calc(100% - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
  padding: 0;
  margin: auto;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--surface);
  color: var(--ink);
}

.photo-share-dialog:modal { overscroll-behavior: contain; }
.photo-share-dialog::backdrop { background: rgb(0 0 0 / 70%); overflow: hidden; overscroll-behavior: contain; }
.photo-share-content { display: grid; gap: 14px; padding: 16px; }
.photo-share-heading, .photo-share-search, .photo-share-recipients li { display: flex; align-items: center; gap: 8px; }
.photo-share-heading { justify-content: space-between; }
.photo-share-heading h1 { margin: 0; font: 700 1.25rem var(--display); }
.photo-share-preview { object-fit: cover; border: 1px solid var(--line); border-radius: 10px; }
.photo-share-options { display: flex; flex-wrap: wrap; gap: 8px; }
.photo-share-internal { justify-self: start; min-block-size: 44px; }
.photo-share-search input,
.photo-share-link {
  flex: 1;
  min-inline-size: 0;
  min-block-size: 44px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--canvas);
  color: var(--ink);
  font-size: 1rem;
}
.photo-share-link { width: 100%; margin-block-start: 8px; }
.photo-share-content .share-button { min-block-size: 44px; }
.photo-share-content button:disabled { opacity: .6; cursor: default; }
.photo-share-recipients { padding: 0; margin: 0; list-style: none; }
.photo-share-recipients li { padding-block: 8px; border-block-start: 1px solid var(--line); }
.photo-share-recipients li > span:not(.avatar-frame) { flex: 1; min-inline-size: 0; overflow-wrap: anywhere; }
.photo-share-recipients small { display: block; color: var(--muted); }
.photo-share-status { margin: 0; color: var(--muted); }
.photo-share-copy-status:not(:empty) { margin-block-start: 8px; }
</style>
