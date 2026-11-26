<script setup lang="ts">
import { photoMaxBytes, photoTypes } from '#shared/types/account'

const { data: session } = await useAccount()
if (!session.value?.account) await navigateTo('/cuenta')

const photo = shallowRef<File>()
const preview = ref('')
const uploadId = ref('')
const caption = ref('')
const error = ref('')
const pending = ref(false)
const progress = ref<number>()
let request: XMLHttpRequest | undefined

function selectPhoto(event: Event) {
  const field = event.target as HTMLInputElement
  const file = field.files?.[0]
  if (!file) return
  error.value = ''
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''
  photo.value = undefined

  if (file.size > photoMaxBytes || file.size === 0 || !photoTypes.includes(file.type)) {
    error.value = 'Selecciona una foto JPEG, PNG o WebP de hasta 10 MB.'
    field.value = ''
    return
  }

  uploadId.value = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  photo.value = file
  preview.value = URL.createObjectURL(file)
}

function sendPhoto(form: FormData) {
  return new Promise<{ username: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    request = xhr
    xhr.open('POST', '/api/posts')
    xhr.responseType = 'json'
    xhr.timeout = 120_000
    xhr.setRequestHeader('x-idolgram-request', accountHeaders['x-idolgram-request'])
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress.value = Math.round(event.loaded / event.total * 100)
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.username) {
        resolve(xhr.response)
        return
      }
      reject(new Error(xhr.response?.data?.message ?? 'No se pudo publicar la foto. Inténtalo de nuevo.'))
    }
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Se interrumpió la subida. Puedes volver a intentarlo.'))
    xhr.onabort = () => reject(new Error('La subida se canceló.'))
    xhr.send(form)
  })
}

async function publishPhoto() {
  if (!photo.value || pending.value) return
  error.value = ''
  pending.value = true
  progress.value = undefined
  const form = new FormData()
  form.set('photo', photo.value)
  form.set('uploadId', uploadId.value)
  form.set('caption', caption.value)
  try {
    const { username } = await sendPhoto(form)
    clearNuxtData(`profile:${username}`)
    await navigateTo(`/idol/${username}`)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'No se pudo publicar la foto.'
  } finally {
    request = undefined
    pending.value = false
  }
}

onBeforeUnmount(() => {
  request?.abort()
  if (preview.value) URL.revokeObjectURL(preview.value)
})

useSeoMeta({ title: 'Publicar foto · Idolgram' })
</script>

<template>
  <main v-if="session?.account" id="contenido" class="account-page publish-page">
    <h1>Publicar foto</h1>
    <form class="account-form" @submit.prevent="publishPhoto">
      <fieldset :disabled="pending">
        <label>
          Foto
          <input type="file" :accept="photoTypes.join(',')" required @change="selectPhoto">
          <small>JPEG, PNG o WebP. Máximo 10 MB.</small>
        </label>
        <img v-if="preview" class="publish-preview" :src="preview" alt="Vista previa de la foto">
        <label>Descripción <textarea v-model="caption" rows="3" maxlength="1000" /></label>
        <div v-if="pending" class="publish-progress">
          <progress v-if="progress !== undefined && progress < 100" :value="progress" max="100" aria-label="Progreso de subida" />
          <span role="status">{{ progress === 100 ? 'Procesando foto…' : 'Subiendo foto…' }}</span>
        </div>
        <p v-if="error" class="account-error" role="alert">{{ error }}</p>
        <button class="account-primary" type="submit" :disabled="!photo">Publicar foto</button>
      </fieldset>
    </form>
  </main>
</template>
