<script setup lang="ts">
import { postPhotoUrlPattern } from '#shared/types/photo-share'

const { publicacion: postId, perfil: profileUsername, foto, recibidos } = useRoute().query
const returnToPhoto = typeof foto === 'string' && postPhotoUrlPattern.test(foto) ? foto : undefined
const returnToPost = typeof postId === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(postId)
  ? { path: `/p/${postId}`, query: { foto: returnToPhoto } }
  : null
const returnToProfile = typeof profileUsername === 'string' && /^[a-z0-9_]{3,30}$/.test(profileUsername)
  ? `/idol/${profileUsername}`
  : null
const returnTo = returnToPost ?? returnToProfile ?? (recibidos === '1' ? '/recibidos' : null)
const { data: session, refresh } = await useAccount()
if (session.value?.account) await navigateTo(returnTo ?? `/idol/${session.value.account.username}`)

const register = ref(false)
const form = reactive({ email: '', password: '', username: '', displayName: '' })
const error = ref('')
const pending = ref(false)

function toggleMode() {
  register.value = !register.value
  error.value = ''
}

async function submitAccount() {
  error.value = ''
  pending.value = true
  try {
    const { username } = await $fetch<{ username: string }>(register.value ? '/api/auth/register' : '/api/auth/login', {
      method: 'POST',
      headers: accountHeaders,
      body: form,
    })
    form.password = ''
    await refresh()
    await navigateTo(returnTo ?? `/idol/${username}`)
  } catch (cause) {
    error.value = accountErrorMessage(cause, 'No se pudo completar la solicitud. Inténtalo de nuevo.')
  } finally {
    pending.value = false
  }
}

useSeoMeta({ title: 'Cuenta · Idolgram' })
</script>

<template>
  <main id="contenido" class="account-page">
    <h1>{{ register ? 'Crea tu cuenta' : 'Inicia sesión' }}</h1>
    <form class="account-form" @submit.prevent="submitAccount">
      <fieldset :disabled="pending">
        <label v-if="register">
          Nombre visible
          <input v-model="form.displayName" name="displayName" autocomplete="nickname" maxlength="80" required>
        </label>
        <label v-if="register">
          Usuario
          <input v-model="form.username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" pattern="[A-Za-z0-9_]{3,30}" maxlength="30" required>
          <small>De 3 a 30 letras, números o guiones bajos.</small>
        </label>
        <label>
          Correo
          <input v-model="form.email" name="email" type="email" :autocomplete="register ? 'email' : 'username'" maxlength="254" required>
        </label>
        <label>
          Contraseña
          <input v-model="form.password" name="password" type="password" :autocomplete="register ? 'new-password' : 'current-password'" minlength="8" maxlength="128" required>
        </label>
        <p v-if="error" class="account-error" role="alert">{{ error }}</p>
        <button class="account-primary" type="submit">
          {{ pending ? 'Un momento…' : register ? 'Crear cuenta' : 'Iniciar sesión' }}
        </button>
      </fieldset>
    </form>
    <button class="account-text-button" type="button" :disabled="pending" @click="toggleMode">
      {{ register ? 'Ya tengo una cuenta' : 'Crear una cuenta' }}
    </button>
  </main>
</template>
