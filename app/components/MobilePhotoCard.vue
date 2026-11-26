<script setup lang="ts">
import type { IdolProfile, PhotoPost } from '#shared/types/gallery'

const props = defineProps<{ post: PhotoPost, author: IdolProfile, selected?: boolean, openComments?: boolean }>()
const emit = defineEmits<{ deleted: [id: string] }>()
const card = useTemplateRef<HTMLElement>('card')
const showInteractions = ref(Boolean(props.selected))
const dates = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' })
let observer: IntersectionObserver | undefined

onMounted(() => {
  if (showInteractions.value || !card.value) return
  if (!('IntersectionObserver' in window)) {
    showInteractions.value = true
    return
  }
  observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    showInteractions.value = true
    observer?.disconnect()
  }, { rootMargin: '240px 0px' })
  observer.observe(card.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <article :id="`foto-${post.id}`" ref="card" class="mobile-photo-card" tabindex="-1">
    <header>
      <NuxtLink :to="`/idol/${author.username}`" class="feed-person">
        <ProfileAvatar :src="author.avatarUrl" />
        <span class="feed-person-text">
          <strong>@{{ author.username }} <OfficialBadge v-if="author.isOfficial" /></strong>
          <small>{{ author.displayName }}</small>
        </span>
      </NuxtLink>
    </header>
    <figure class="mobile-photo-media">
      <span class="photo-blur-background" aria-hidden="true">
        <img :src="post.thumbnailUrl" alt="" loading="lazy" decoding="async">
      </span>
      <img :src="post.imageUrl" :alt="post.altText" decoding="async"
        :loading="selected ? 'eager' : 'lazy'" :fetchpriority="selected ? 'high' : undefined">
    </figure>
    <div class="mobile-photo-details">
      <div class="mobile-photo-actions">
        <PostInteractions v-if="showInteractions" :post-id="post.id" :open-comments="openComments" compact @deleted="emit('deleted', post.id)" />
      </div>
      <p v-if="post.caption" class="feed-caption">{{ post.caption }}</p>
      <time :datetime="post.publishedAt">{{ dates.format(new Date(post.publishedAt)) }}</time>
    </div>
  </article>
</template>
