<script setup lang="ts">
import { UserRound } from '@lucide/vue'

defineProps<{
  src: string | null
}>()
</script>

<template>
  <span class="avatar-frame" aria-hidden="true">
    <img v-if="src" :src="src" alt="" width="220" height="220">
    <UserRound v-else :size="30" />
  </span>
</template>
