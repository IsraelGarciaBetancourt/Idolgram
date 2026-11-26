<script setup lang="ts">
import { LogOut } from '@lucide/vue'

const { data: session, refresh } = await useAccount()
const signingOut = ref(false)
const error = ref('')

async function signOut() {
  const username = session.value?.account?.username
  signingOut.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/logout', { method: 'POST', headers: accountHeaders })
    await refresh()
    if (username) await navigateTo(`/idol/${username}`)
  } catch {
    error.value = 'No se pudo cerrar la sesión.'
  } finally {
    signingOut.value = false
  }
}
</script>

<template>
  <button type="button" class="sign-out-button" :disabled="signingOut" @click="signOut">
    <LogOut :size="19" aria-hidden="true" /><span>Salir</span>
  </button>
  <span v-if="error" class="account-error" role="alert">{{ error }}</span>
</template>
