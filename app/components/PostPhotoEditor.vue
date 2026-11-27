<script setup lang="ts">
import { ArrowLeft, ArrowUp, ImagePlus, Images, Plus, X } from '@lucide/vue'
import { photoAccept, preparePhoto } from '~/composables/preparePhoto'
import { postPhotoBatchMaxBytes, postPhotoLimit } from '#shared/types/gallery'
import type { PhotoCollectionPost } from '#shared/types/gallery'

const { backTo, post } = defineProps<{ backTo: string, post?: PhotoCollectionPost }>()
const existing = computed(() => post?.photos ?? [])
const selected = shallowRef<{ file: File, url: string }[]>([])
const total = computed(() => existing.value.length + selected.value.length)
const active = ref(0)
const previews = computed(() => [
  ...existing.value.map(photo => ({ url: photo.imageUrl, thumb: photo.thumbnailUrl, label: photo.altText })),
  ...selected.value.map(photo => ({ url: photo.url, thumb: photo.url, label: photo.file.name })),
])
const activePreview = computed(() => previews.value[active.value])
const caption = ref('')
const error = ref('')
const preparing = ref(false)
const submitting = ref(false)
const busy = computed(() => preparing.value || submitting.value)
const dragging = ref(false)
const progress = ref<number>()
const input = useTemplateRef<HTMLInputElement>('picker')
let uploadId = ''
let request: XMLHttpRequest | undefined
let unmounted = false

function chooseFiles() {
  input.value?.click()
}

async function addFiles(files: File[]) {
  if (!files.length || busy.value) return
  const max = postPhotoLimit - total.value
  if (files.length > max) {
    error.value = max ? `Puedes añadir hasta ${max} ${max === 1 ? 'foto más' : 'fotos más'}.` : 'La publicación ya tiene el máximo de fotos.'
    return
  }

  preparing.value = true
  error.value = ''
  try {
    const batch: File[] = []
    for (const file of files) batch.push(await preparePhoto(file))
    const size = [...selected.value.map(photo => photo.file), ...batch].reduce((sum, file) => sum + file.size, 0)
    if (size > postPhotoBatchMaxBytes) throw new Error('Puedes subir hasta 40 MB de fotos por vez.')
    if (unmounted) return
    active.value = total.value
    selected.value = [...selected.value, ...batch.map(file => ({ file, url: URL.createObjectURL(file) }))]
    uploadId = ''
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudieron preparar las fotos.'
  } finally {
    preparing.value = false
  }
}

function pick(event: Event) {
  const field = event.target as HTMLInputElement
  const files = Array.from(field.files ?? [])
  field.value = ''
  void addFiles(files)
}

function drop(event: DragEvent) {
  dragging.value = false
  void addFiles(Array.from(event.dataTransfer?.files ?? []))
}

async function removePhoto(index: number) {
  const offset = index - existing.value.length
  URL.revokeObjectURL(selected.value[offset]!.url)
  selected.value = selected.value.filter((_, i) => i !== offset)
  if (active.value > index) active.value--
  active.value = Math.min(active.value, Math.max(0, total.value - 1))
  uploadId = ''
  error.value = ''
  await nextTick()
  if (total.value) document.getElementById(`composer-thumb-${active.value}`)?.focus()
  else document.getElementById('composer-choose')?.focus()
}

function sendPhotos(form: FormData) {
  return new Promise<{ id: string, username: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    request = xhr
    xhr.open(post ? 'PATCH' : 'POST', post ? `/api/posts/${post.id}` : '/api/posts')
    xhr.responseType = 'json'
    xhr.timeout = 120_000
    xhr.setRequestHeader('x-idolgram-request', accountHeaders['x-idolgram-request'])
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress.value = Math.round(event.loaded / event.total * 100)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.id && xhr.response?.username) resolve(xhr.response)
      else if (xhr.status === 413) reject(new Error(xhr.response?.data?.message ?? 'La subida es demasiado grande. Prueba con menos fotos a la vez.'))
      else reject(new Error(xhr.response?.data?.message ?? 'No se pudo guardar la publicación. Inténtalo de nuevo.'))
    }
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Se interrumpió la subida. Puedes volver a intentarlo.'))
    xhr.onabort = () => reject(new Error('La subida se canceló.'))
    xhr.send(form)
  })
}

async function save() {
  if (!selected.value.length || busy.value) return
  error.value = ''
  submitting.value = true
  progress.value = undefined
  uploadId ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
  const form = new FormData()
  for (const { file } of selected.value) form.append('photo', file)
  form.set('uploadId', uploadId)
  if (!post) form.set('caption', caption.value)
  try {
    const { id, username } = await sendPhotos(form)
    clearNuxtData(key => key === `profile:${username}` || key === `post:${id}`)
    await navigateTo(`/p/${id}`, { replace: true })
  } catch (cause) {
    if (!unmounted) error.value = cause instanceof Error ? cause.message : 'No se pudo guardar la publicación.'
  } finally {
    request = undefined
    submitting.value = false
  }
}

onBeforeUnmount(() => {
  unmounted = true
  request?.abort()
  for (const { url } of selected.value) URL.revokeObjectURL(url)
})
</script>

<template>
  <main id="contenido" class="photo-composer">
    <header class="composer-heading">
      <NuxtLink :to="backTo" class="composer-back" aria-label="Volver">
        <ArrowLeft :size="21" aria-hidden="true" />
      </NuxtLink>
      <h1>{{ post ? 'Editar publicación' : 'Nueva publicación' }}</h1>
    </header>

    <form class="composer-layout" @submit.prevent="save">
      <section class="composer-media" aria-labelledby="composer-photos">
        <div class="composer-section-heading">
          <h2 id="composer-photos"><Images :size="20" aria-hidden="true" /> Fotos</h2>
          <span role="status">{{ total }} / {{ postPhotoLimit }}</span>
        </div>

        <input ref="picker" type="file" :accept="photoAccept" multiple hidden :disabled="busy || total >= postPhotoLimit" @change="pick">
        <div
          class="composer-stage" :class="{ 'composer-stage--dragging': dragging, 'composer-stage--filled': total }"
          @dragover.prevent="dragging = !busy && total < postPhotoLimit" @dragleave.self="dragging = false" @drop.prevent="drop"
        >
          <template v-if="activePreview">
            <img :src="activePreview.url" :alt="activePreview.label">
            <span v-if="active === 0" class="composer-cover">Portada</span>
          </template>
          <div v-else class="composer-empty">
            <span class="composer-upload-icon"><ImagePlus :size="34" :stroke-width="1.6" aria-hidden="true" /></span>
            <h3>Elige las fotos de tu publicación</h3>
            <p>Selecciona varias a la vez o arrástralas aquí.</p>
            <button id="composer-choose" class="composer-button composer-button--pick" type="button" :disabled="busy" @click="chooseFiles">
              Seleccionar fotos
            </button>
          </div>
        </div>

        <div v-if="total" class="composer-strip" role="group" aria-label="Fotos de la publicación">
          <div v-for="(preview, index) in previews" :key="preview.url" class="composer-thumb">
            <button
              :id="`composer-thumb-${index}`" class="composer-thumb-preview" type="button"
              :aria-label="`Ver foto ${index + 1}${index === 0 ? ', portada' : ''}`"
              :aria-current="index === active ? 'true' : undefined" @click="active = index"
            >
              <img :src="preview.thumb" alt="">
            </button>
            <button
              v-if="index >= existing.length" class="composer-remove" type="button" :disabled="busy"
              :aria-label="`Quitar foto ${index + 1}`" @click="removePhoto(index)"
            >
              <X :size="15" aria-hidden="true" />
            </button>
          </div>
          <button
            v-if="total < postPhotoLimit" class="composer-add" type="button" :disabled="busy"
            aria-label="Añadir más fotos" @click="chooseFiles"
          >
            <Plus :size="24" aria-hidden="true" />
          </button>
        </div>
        <p class="composer-hint">JPEG, PNG, WebP o HEIC · 10 MB por foto · 40 MB por subida</p>
      </section>

      <section class="composer-details" aria-labelledby="composer-details">
        <h2 id="composer-details">{{ post ? 'Añadir fotos' : 'Detalles' }}</h2>
        <p v-if="post" class="composer-hint">Las fotos nuevas se añadirán al final de la publicación.</p>
        <label v-else class="composer-caption">
          Pie de foto
          <textarea v-model="caption" rows="5" maxlength="1000" placeholder="Escribe un pie de foto…" :disabled="submitting" />
        </label>
        <p v-if="!post" class="composer-caption-count">{{ caption.length }} / 1000</p>

        <div class="composer-actions">
          <div v-if="busy" class="publish-progress">
            <progress v-if="submitting && progress !== 100" :value="progress" max="100" aria-label="Progreso de subida" />
            <span role="status">{{ preparing ? 'Preparando fotos…' : progress === 100 ? 'Procesando fotos…' : 'Subiendo fotos…' }}</span>
          </div>
          <p v-if="error" class="account-error" role="alert">{{ error }}</p>
          <button class="composer-button composer-button--submit" type="submit" :disabled="!selected.length || busy">
            <ArrowUp :size="18" aria-hidden="true" /> {{ post ? 'Guardar cambios' : 'Publicar' }}
          </button>
          <NuxtLink class="composer-cancel" :to="backTo">Cancelar</NuxtLink>
        </div>
      </section>
    </form>
  </main>
</template>

<style scoped>
#__nuxt > .photo-composer#contenido {
  width: min(calc(100% - 32px), 940px);
  margin: clamp(24px, 5vw, 62px) auto;
}

.composer-heading,
.composer-section-heading,
.composer-section-heading h2 {
  display: flex;
  align-items: center;
  gap: 12px;
}

.composer-heading {
  gap: 16px;
  margin-bottom: 22px;
}

.composer-heading h1 {
  margin: 0;
  font: 700 clamp(1.65rem, 4vw, 2.55rem)/1.06 var(--display);
  letter-spacing: -.04em;
}

.composer-back {
  display: grid;
  flex: 0 0 44px;
  height: 44px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 12px;
  color: var(--ink);
}

.composer-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(250px, 1fr);
  border: 1px solid var(--line);
  border-radius: 20px;
  background: var(--surface);
}

.composer-media,
.composer-details {
  min-width: 0;
  padding: clamp(16px, 3vw, 28px);
}

.composer-section-heading {
  justify-content: space-between;
  margin-bottom: 16px;
}

.composer-section-heading h2,
.composer-details h2 {
  margin: 0;
  font: 700 1.13rem/1.3 var(--display);
}

.composer-section-heading svg { color: var(--lilac); }

.composer-section-heading > span {
  padding: 5px 9px;
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--muted);
  font-size: .78rem;
  font-variant-numeric: tabular-nums;
}

.composer-stage {
  position: relative;
  display: grid;
  height: clamp(250px, 46vw, 390px);
  place-items: center;
  overflow: hidden;
  border: 1px dashed #66567d;
  border-radius: 15px;
  background: radial-gradient(ellipse at 50% 24%, #322347 0%, #1f192d 48%, #16131f 100%);
}

.composer-stage--filled {
  border-style: solid;
  border-color: var(--line);
  background: #100e17;
}

.composer-stage--dragging { border-color: var(--lime); box-shadow: inset 0 0 0 2px var(--lime); }

.composer-stage > img {
  width: 100%;
  height: 100%;
  min-height: 0;
  object-fit: contain;
}

.composer-empty {
  display: grid;
  justify-items: center;
  padding: 16px;
  text-align: center;
}

.composer-upload-icon {
  display: grid;
  width: 68px;
  height: 68px;
  margin-bottom: 15px;
  place-items: center;
  border: 1px solid #8e74ab73;
  border-radius: 21px;
  background: #a784d027;
  color: #e7d8ff;
}

.composer-empty h3 {
  margin: 0;
  font: 700 clamp(1.02rem, 2.7vw, 1.32rem)/1.25 var(--display);
}

.composer-empty p,
.composer-hint,
.composer-caption-count {
  color: var(--muted);
  font-size: .82rem;
  line-height: 1.55;
}

.composer-empty p { margin: 6px 0 18px; }
.composer-hint { margin: 12px 0 0; }

.composer-cover {
  position: absolute;
  inset: 10px auto auto 10px;
  padding: 4px 9px;
  border-radius: 8px;
  background: #100e17e8;
  color: white;
  font-size: .76rem;
  font-weight: 800;
}

.composer-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

.composer-thumb {
  position: relative;
  width: 68px;
  height: 68px;
}

.composer-thumb-preview,
.composer-add {
  display: grid;
  width: 68px;
  height: 68px;
  padding: 0;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 11px;
  overflow: hidden;
  background: #100e17;
  color: var(--lilac);
  cursor: pointer;
}

.composer-thumb-preview[aria-current="true"] { border: 2px solid var(--lime); }
.composer-thumb-preview img { width: 100%; height: 100%; object-fit: cover; }

.composer-remove {
  position: absolute;
  inset: 2px 2px auto auto;
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  border: 1px solid #ffffff35;
  border-radius: 50%;
  background: #100e17ef;
  color: white;
  cursor: pointer;
}

.composer-add { border: 1px dashed #66567d; }

.composer-details {
  display: flex;
  flex-direction: column;
  border-inline-start: 1px solid var(--line);
}

.composer-caption {
  display: grid;
  gap: 8px;
  margin-top: 18px;
  font-size: .9rem;
  font-weight: 700;
}

.composer-caption textarea {
  width: 100%;
  min-height: 118px;
  padding: 11px 12px;
  resize: vertical;
  border: 1px solid var(--line);
  border-radius: 11px;
  background: #100e17;
  color: var(--ink);
  font-size: 1rem;
  font-weight: 500;
}

.composer-caption-count { margin: 6px 0 0; text-align: end; }

.composer-actions {
  display: grid;
  gap: 10px;
  margin-top: auto;
  padding-top: 22px;
}

.composer-button,
.composer-cancel {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 15px;
  border: 1px solid transparent;
  border-radius: 10px;
  font-size: .9rem;
  font-weight: 800;
}

.composer-button { cursor: pointer; }
.composer-button--pick { background: #eadfff; color: #241934; }
.composer-button--submit { background: var(--lime); color: #171c0c; }
.composer-button:disabled, .composer-add:disabled, .composer-remove:disabled { opacity: .58; cursor: default; }
.composer-cancel { color: var(--muted); }
.composer-back:hover, .composer-add:hover, .composer-cancel:hover { background: #312840; color: var(--ink); }
.composer-button:hover:enabled { filter: brightness(1.08); }

@media (min-width: 1050px) and (min-height: 600px) {
  #__nuxt > .photo-composer#contenido {
    width: min(calc(100% - 226px), 940px);
    margin-inline-start: calc(178px + max(24px, (100% - 178px - 940px) / 2));
  }
}

@media (max-width: 680px) {
  .composer-layout { grid-template-columns: minmax(0, 1fr); }
  .composer-details { border-inline-start: 0; border-top: 1px solid var(--line); }
  .composer-thumb, .composer-thumb-preview, .composer-add { width: 60px; height: 60px; }
}
</style>
