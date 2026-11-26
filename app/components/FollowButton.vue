<script setup lang="ts">
import type { FollowState } from '#shared/types/gallery'

const props = defineProps<{ username: string, following: boolean }>()
const emit = defineEmits<{ change: [FollowState] }>()
const { data: session } = await useAccount()
const pending = ref(false)
const error = ref('')

async function toggleFollow() {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    const state = await $fetch(`/api/profiles/${encodeURIComponent(props.username)}/follow`, {
      method: 'PUT',
      headers: accountHeaders,
      body: { following: !props.following },
    })
    emit('change', state)
  } catch (cause) {
    error.value = accountErrorMessage(cause, 'No se pudo actualizar el seguimiento.')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <span class="follow-control">
    <button
      v-if="session?.account" class="share-button follow-button" type="button" :disabled="pending"
      :aria-pressed="following" @click="toggleFollow"
    >{{ following ? 'Siguiendo' : 'Seguir' }}</button>
    <NuxtLink v-else class="share-button follow-button" :to="{ path: '/cuenta', query: { perfil: username } }">Seguir</NuxtLink>
    <span v-if="error" class="account-error follow-error" role="alert">{{ error }}</span>
  </span>
</template>
