<script setup lang="ts">
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import type { RouteLocationRaw } from 'vue-router'
import type { PostPhoto } from '#shared/types/gallery'

const { photos, to, eager } = defineProps<{ photos: PostPhoto[], to?: RouteLocationRaw, eager?: boolean }>()
const link = resolveComponent('NuxtLink')
const track = useTemplateRef<HTMLElement>('track')
const current = defineModel<number>('activeIndex', { default: 0 })
const initialIndex = current.value
const announcement = ref('')
const multiple = computed(() => photos.length > 1)
let frame = 0
let settleTimer: ReturnType<typeof setTimeout> | undefined
let settledIndex = initialIndex
let pendingIndex: number | undefined

function scrollIndex() {
  const element = track.value
  return element?.clientWidth ? Math.round(element.scrollLeft / element.clientWidth) : 0
}

function settle() {
  const index = scrollIndex()
  pendingIndex = undefined
  current.value = index
  if (index !== settledIndex) {
    settledIndex = index
    announcement.value = `Foto ${index + 1} de ${photos.length}`
  }
}

function onScroll() {
  if (!frame) {
    frame = requestAnimationFrame(() => {
      frame = 0
      if (pendingIndex === undefined) current.value = scrollIndex()
    })
  }
  if (track.value && !('onscrollend' in track.value)) {
    clearTimeout(settleTimer)
    settleTimer = setTimeout(settle, 120)
  }
}

function goTo(index: number) {
  const slide = track.value?.children[index] as HTMLElement | undefined
  if (!slide || index === pendingIndex || (pendingIndex === undefined && index === scrollIndex())) return
  pendingIndex = index
  current.value = index
  track.value?.scrollTo({ left: slide.offsetLeft })
}

function step(direction: -1 | 1) {
  goTo((pendingIndex ?? scrollIndex()) + direction)
}

function startManualScroll() {
  pendingIndex = undefined
}

onMounted(() => {
  if (!initialIndex) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const slide = track.value?.children[initialIndex] as HTMLElement | undefined
    if (slide) track.value?.scrollTo({ left: slide.offsetLeft, behavior: 'instant' })
  })
})

onBeforeUnmount(() => {
  clearTimeout(settleTimer)
  if (frame) cancelAnimationFrame(frame)
})
</script>

<template>
  <div
    class="post-carousel" :class="{ 'post-carousel--multiple': multiple }"
    :role="multiple ? 'region' : undefined" :aria-roledescription="multiple ? 'carrusel' : undefined"
    :aria-label="multiple ? 'Fotos de la publicación' : undefined"
  >
    <div v-if="multiple" class="post-carousel-controls">
      <button type="button" aria-label="Foto anterior" :aria-disabled="current === 0" @click="step(-1)">
        <ChevronLeft :size="22" aria-hidden="true" />
      </button>
      <button type="button" aria-label="Foto siguiente" :aria-disabled="current === photos.length - 1" @click="step(1)">
        <ChevronRight :size="22" aria-hidden="true" />
      </button>
    </div>
    <div
      ref="track" class="post-carousel-track" :tabindex="multiple ? 0 : undefined"
      :role="multiple ? 'group' : undefined" :aria-label="multiple ? 'Fotos' : undefined"
      @scroll.passive="onScroll" @scrollend="settle" @pointerdown="startManualScroll"
    >
      <div
        v-for="(photo, index) in photos" :key="photo.imageUrl" class="post-carousel-slide"
        :role="multiple ? 'group' : undefined" :aria-roledescription="multiple ? 'foto' : undefined"
        :aria-label="multiple ? `${index + 1} de ${photos.length}` : undefined"
      >
        <component :is="to ? link : 'div'" :to="to" :prefetch="to ? false : undefined" class="post-carousel-frame">
          <span class="photo-blur-background" aria-hidden="true">
            <img :src="photo.thumbnailUrl" alt="" loading="lazy" decoding="async">
          </span>
          <img :src="photo.imageUrl" :alt="photo.altText" decoding="async" :draggable="false"
            :loading="eager && index === initialIndex ? 'eager' : 'lazy'" :fetchpriority="eager && index === initialIndex ? 'high' : undefined">
        </component>
      </div>
    </div>

    <template v-if="multiple">
      <span class="post-carousel-count" aria-hidden="true">{{ current + 1 }} / {{ photos.length }}</span>
      <div class="post-carousel-markers" role="group" aria-label="Elegir foto">
        <button
          v-for="(photo, index) in photos" :key="photo.imageUrl" type="button"
          :aria-label="`Ir a la foto ${index + 1}`" :aria-current="index === current ? 'true' : undefined"
          @click="goTo(index)"
        />
      </div>
      <p class="sr-only" role="status">{{ announcement }}</p>
    </template>
  </div>
</template>

<style scoped>
.post-carousel {
  display: block;
  position: relative;
  width: 100%;
  min-width: 0;
}

.post-carousel-track {
  position: relative;
  display: flex;
  width: 100%;
}

.post-carousel--multiple .post-carousel-track {
  aspect-ratio: 4 / 5;
  max-block-size: min(72svh, 680px, var(--post-carousel-max-height, 680px));
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}

.post-carousel-track::-webkit-scrollbar {
  display: none;
}

.post-carousel-slide {
  flex: 0 0 100%;
  min-width: 0;
  scroll-snap-align: center;
}

.post-carousel-frame {
  display: block;
  position: relative;
  height: 100%;
  isolation: isolate;
}

.post-carousel--multiple .post-carousel-frame > img {
  display: block;
  width: 100%;
  height: 100%;
  max-block-size: none;
  object-fit: contain;
}

.post-carousel-controls {
  position: absolute;
  inset: 50% 10px auto;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  transform: translateY(-50%);
  pointer-events: none;
}

.post-carousel-controls button {
  display: grid;
  width: 42px;
  height: 42px;
  place-items: center;
  border: 1px solid #ffffff38;
  border-radius: 50%;
  background: #100e17e8;
  color: #fff;
  cursor: pointer;
  pointer-events: auto;
}

.post-carousel-controls button[aria-disabled="true"] {
  opacity: .55;
  cursor: default;
}

.post-carousel-count,
.post-carousel-markers {
  position: absolute;
  z-index: 1;
  border-radius: 999px;
  background: #100e17e8;
  color: #fff;
}

.post-carousel-count {
  inset: 12px 12px auto auto;
  padding: 4px 9px;
  font-size: .75rem;
  font-weight: 800;
}

.post-carousel-markers {
  inset: auto auto 10px 50%;
  display: flex;
  padding-inline: 5px;
  transform: translateX(-50%);
}

.post-carousel-markers button {
  display: grid;
  width: 24px;
  height: 28px;
  place-items: center;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.post-carousel-markers button::before {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #e6def0;
  content: '';
}

.post-carousel-markers button[aria-current="true"]::before {
  width: 10px;
  height: 7px;
  background: var(--lime);
  border-radius: 8px;
}

.post-carousel :focus-visible { outline-offset: -3px; }

@media (prefers-reduced-motion: no-preference) {
  .post-carousel--multiple .post-carousel-track { scroll-behavior: smooth; }
}
</style>
