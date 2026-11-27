<script setup lang="ts">
import { photoAccept, preparePhoto } from '~/composables/preparePhoto'

const { data: session, refresh } = await useAccount()
const account = session.value?.account
if (!account) await navigateTo('/cuenta')

const form = reactive({
  displayName: account?.displayName ?? '',
  groupName: account?.groupName ?? '',
  role: account?.role ?? '',
  bio: account?.bio ?? '',
})
const pending = ref(false)
const error = ref('')
const avatarFile = shallowRef<File>()
const avatarPreview = ref('')
const avatarError = ref('')
const avatarMessage = ref('')
const avatarPending = ref(false)

async function selectAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
  avatarPreview.value = ''
  avatarFile.value = undefined
  avatarError.value = ''
  avatarMessage.value = ''
  avatarPending.value = true
  try {
    const prepared = await preparePhoto(file)
    avatarFile.value = prepared
    avatarPreview.value = URL.createObjectURL(prepared)
  } catch (cause) {
    avatarError.value = cause instanceof Error ? cause.message : 'No se pudo preparar la foto.'
    input.value = ''
  } finally {
    avatarPending.value = false
  }
}

async function saveAvatar() {
  if (!avatarFile.value || avatarPending.value) return
  avatarPending.value = true
  avatarError.value = ''
  avatarMessage.value = ''
  const body = new FormData()
  body.set('photo', avatarFile.value)
  try {
    await $fetch('/api/account/avatar', { method: 'POST', headers: accountHeaders, body })
    clearNuxtData(`profile:${account!.username}`)
    await refresh()
    avatarFile.value = undefined
    if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
    avatarPreview.value = ''
    avatarMessage.value = 'Foto de perfil actualizada.'
  } catch (cause) {
    avatarError.value = accountErrorMessage(cause, 'No se pudo actualizar la foto de perfil.')
  } finally {
    avatarPending.value = false
  }
}

onBeforeUnmount(() => {
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
})

async function saveProfile() {
  error.value = ''
  pending.value = true
  try {
    const { username } = await $fetch('/api/account/profile', { method: 'PATCH', headers: accountHeaders, body: form })
    clearNuxtData(`profile:${username}`)
    await refresh()
    await navigateTo(`/idol/${username}`)
  } catch (cause) {
    error.value = accountErrorMessage(cause, 'No se pudieron guardar los cambios.')
  } finally {
    pending.value = false
  }
}

useSeoMeta({ title: 'Editar perfil · Idolgram' })
</script>

<template>
  <main v-if="account" id="contenido" class="account-page">
    <h1>Editar perfil</h1>
    <form class="account-form avatar-form" @submit.prevent="saveAvatar">
      <fieldset :disabled="avatarPending || pending">
        <ProfileAvatar class="edit-avatar" :src="avatarPreview || session?.account?.avatarUrl || null" />
        <label>
          Foto de perfil
          <input type="file" :accept="photoAccept" @change="selectAvatar">
          <small>JPEG, PNG o WebP. Máximo 10 MB. La foto se recortará en forma cuadrada.</small>
        </label>
        <p v-if="avatarError" class="account-error" role="alert">{{ avatarError }}</p>
        <p v-if="avatarMessage" role="status">{{ avatarMessage }}</p>
        <button class="share-button" type="submit" :disabled="!avatarFile">
          {{ avatarPending ? 'Guardando foto…' : 'Guardar foto' }}
        </button>
      </fieldset>
    </form>
    <form class="account-form" @submit.prevent="saveProfile">
      <fieldset :disabled="pending || avatarPending">
        <label>Nombre visible <input v-model="form.displayName" maxlength="80" required></label>
        <label>Grupo <input v-model="form.groupName" maxlength="80"></label>
        <label>Rol <input v-model="form.role" maxlength="80"></label>
        <label>Biografía <textarea v-model="form.bio" maxlength="300" rows="4" /></label>
        <p v-if="error" class="account-error" role="alert">{{ error }}</p>
        <button class="account-primary" type="submit">{{ pending ? 'Guardando…' : 'Guardar cambios' }}</button>
      </fieldset>
    </form>
    <PushNotificationSettings />
    <NuxtLink :to="`/idol/${account.username}`" class="account-text-button">Volver al perfil</NuxtLink>
  </main>
</template>
