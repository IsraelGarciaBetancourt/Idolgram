<script setup lang="ts">
const { data: session } = await useAccount()
if (!session.value?.account) await navigateTo('/cuenta')

useSeoMeta({ title: 'Nueva publicación · Idolgram' })
</script>

<template>
  <PostPhotoEditor v-if="session?.account" :back-to="`/idol/${session.account.username}`" />
</template>
