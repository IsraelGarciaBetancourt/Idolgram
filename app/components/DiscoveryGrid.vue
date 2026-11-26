<script setup lang="ts">
import type { DiscoveryPhoto } from '#shared/types/gallery'

defineProps<{ posts: DiscoveryPhoto[], prioritize?: boolean }>()
const route = useRoute()
</script>

<template>
  <ul class="discovery-grid" role="list">
    <li v-for="(post, index) in posts" :key="post.id">
      <NuxtLink :to="{ path: `/p/${post.id}`, query: { origen: 'buscar', q: route.query.q, vista: route.query.vista } }" :prefetch="false">
        <img
          :src="post.thumbnailUrl" :alt="post.altText || `Publicación de @${post.username}`"
          width="340" height="340" decoding="async"
          :loading="index < 3 ? 'eager' : 'lazy'" :fetchpriority="prioritize && index === 0 ? 'high' : undefined"
        >
      </NuxtLink>
    </li>
  </ul>
</template>
