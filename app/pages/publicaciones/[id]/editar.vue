<script setup lang="ts">
import type { PostDetail } from '#shared/types/gallery'

const id = String(useRoute().params.id)
const backTo = `/p/${encodeURIComponent(id)}`
const { data: session } = await useAccount()
const { data: detail, error } = await useFetch<PostDetail>(`/api/posts/${encodeURIComponent(id)}`, { key: `post:${id}` })

if (!session.value?.account) {
  await navigateTo({ path: '/cuenta', query: { publicacion: id } })
} else if (!detail.value) {
  throw createError({ statusCode: error.value?.statusCode ?? 404, statusMessage: 'Publicación no encontrada' })
} else if (detail.value.profile.id !== session.value.account.id) {
  throw createError({ statusCode: 403, statusMessage: 'Solo puedes editar tus propias publicaciones' })
}

useSeoMeta({ title: 'Editar publicación · Idolgram' })
</script>

<template>
  <PostPhotoEditor v-if="detail && session?.account?.id === detail.profile.id" :post="detail.post" :back-to="backTo" />
</template>
