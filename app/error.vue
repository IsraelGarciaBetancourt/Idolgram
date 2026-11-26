<script setup lang="ts">
import type { NuxtError } from '#app'
import { ImageOff } from '@lucide/vue'

defineProps<{ error: NuxtError }>()
</script>

<template>
  <BrandHeader />
  <main class="page-width error-page">
    <ImageOff :size="36" :stroke-width="1.5" aria-hidden="true" />
    <h1>{{ error.statusCode === 404 ? 'Página no encontrada' : 'No pudimos cargar esta página' }}</h1>
    <a href="/" class="share-button">Ir al inicio</a>
  </main>
</template>
