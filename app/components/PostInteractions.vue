<script setup lang="ts">
import { Heart, MessageCircle, Pencil, Trash2 } from '@lucide/vue'
import { commentMaxLength } from '#shared/types/gallery'
import type { PostComment, PostInteractions, PostLikeState, PostPhoto } from '#shared/types/gallery'

const { postId, authorId, photo, compact, openComments, actionsTarget } = defineProps<{
  postId: string, authorId: string, photo: PostPhoto, compact?: boolean, openComments?: boolean, actionsTarget?: HTMLElement | null
}>()
const emit = defineEmits<{ deleted: [] }>()
const { data: session } = await useAccount()
const account = computed(() => session.value?.account)
const url = `/api/posts/${encodeURIComponent(postId)}`
const { data: interactions, error: loadError, refresh } = await useFetch<PostInteractions>(`${url}/interactions`, {
  deep: true,
})
const commentsOpen = ref(Boolean(openComments))
const commentsHeading = useTemplateRef<HTMLHeadingElement>('commentsHeading')
const commentsId = useId()
const commentInputId = useId()
const draft = ref('')
const requestId = ref('')
const pending = ref(false)
const error = ref('')
const dates = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' })
const counts = new Intl.NumberFormat('es')
let unsubscribe: (() => void) | undefined
let needsRefresh = false

onMounted(() => {
  unsubscribe = useNuxtApp().$liveUpdates({
    reconnect() {
      if (pending.value) needsRefresh = true
      else void refresh()
    },
    update(event) {
      const state = interactions.value
      if (!state || event.postId !== postId) return
      if (pending.value) needsRefresh = true
      if (event.type === 'like') state.likeCount = event.likeCount
      else {
        state.commentCount = event.commentCount
        if (event.type === 'comment') {
          if (!state.comments.some(comment => comment.id === event.comment.id)) state.comments.unshift(event.comment)
        } else {
          state.comments = state.comments.filter(comment => comment.id !== event.commentId)
        }
      }
    },
  })
})
onBeforeUnmount(() => unsubscribe?.())

function showComments() {
  if (compact) commentsOpen.value = !commentsOpen.value
  else commentsHeading.value?.focus()
}

async function runAction(action: () => Promise<void>, fallback: string) {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    await action()
  } catch (cause) {
    error.value = accountErrorMessage(cause, fallback)
  } finally {
    pending.value = false
    if (needsRefresh) {
      needsRefresh = false
      void refresh()
    }
  }
}

function toggleLike() {
  return runAction(async () => {
    const state = interactions.value
    if (!state) return
    const result = await $fetch<PostLikeState>(`${url}/like`, {
      method: 'PUT',
      headers: accountHeaders,
      body: { liked: !state.liked },
    })
    Object.assign(state, result)
  }, 'No se pudo actualizar tu Me gusta.')
}

function submitComment() {
  return runAction(async () => {
    const state = interactions.value
    const body = draft.value.trim()
    if (!state || !body) return
    requestId.value ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    const { commentCount, ...comment } = await $fetch<PostComment & { commentCount: number }>(`${url}/comments`, {
      method: 'POST',
      headers: accountHeaders,
      body: { body, requestId: requestId.value },
    })
    state.commentCount = commentCount
    if (!state.comments.some(item => item.id === comment.id)) state.comments.unshift(comment)
    draft.value = ''
    requestId.value = ''
  }, 'No se pudo publicar el comentario.')
}

function deleteComment(commentId: number) {
  if (pending.value || !window.confirm('¿Eliminar este comentario?')) return
  return runAction(async () => {
    const commentUrl: string = `${url}/comments/${commentId}`
    const result = await $fetch<{ commentCount: number }>(commentUrl, { method: 'DELETE', headers: accountHeaders })
    const state = interactions.value
    if (state) {
      state.comments = state.comments.filter(comment => comment.id !== commentId)
      state.commentCount = result.commentCount
    }
  }, 'No se pudo eliminar el comentario.')
}

function loadMore() {
  return runAction(async () => {
    const state = interactions.value
    if (!state?.nextBefore) return
    const page = await $fetch<PostInteractions>(`${url}/interactions`, { query: { before: state.nextBefore } })
    state.comments.push(...page.comments)
    state.nextBefore = page.nextBefore
    state.liked = page.liked
    state.likeCount = page.likeCount
    state.commentCount = page.commentCount
  }, 'No se pudieron cargar más comentarios.')
}

function deletePost() {
  if (pending.value || !window.confirm('¿Eliminar esta publicación y sus comentarios?')) return
  return runAction(async () => {
    await $fetch(url, { method: 'DELETE', headers: accountHeaders })
    emit('deleted')
  }, 'No se pudo eliminar la publicación.')
}
</script>

<template>
  <section class="post-interactions" aria-label="Interacciones de la publicación">
    <template v-if="interactions">
      <Teleport :to="actionsTarget ?? 'body'" :disabled="!actionsTarget">
        <div class="post-action-row" role="group" aria-label="Acciones de la publicación">
          <button
            v-if="account"
            type="button"
            class="post-action"
            :aria-label="`Me gusta, ${counts.format(interactions.likeCount)}`"
            :aria-pressed="interactions.liked"
            :disabled="pending"
            @click="toggleLike"
          >
            <Heart :size="22" :fill="interactions.liked ? 'currentColor' : 'none'" aria-hidden="true" />
            <span>{{ counts.format(interactions.likeCount) }}</span>
          </button>
          <NuxtLink v-else class="post-action" :to="{ path: '/cuenta', query: { publicacion: postId, foto: photo.imageUrl } }"
            :aria-label="`Iniciar sesión para dar Me gusta, ${counts.format(interactions.likeCount)}`" :prefetch="false">
            <Heart :size="22" aria-hidden="true" />
            <span>{{ counts.format(interactions.likeCount) }}</span>
          </NuxtLink>
          <button type="button" class="post-action"
            :aria-label="`${compact && commentsOpen ? 'Ocultar' : 'Ver'} comentarios, ${counts.format(interactions.commentCount)}`"
            :aria-expanded="compact ? commentsOpen : undefined" :aria-controls="commentsId" @click="showComments">
            <MessageCircle :size="22" aria-hidden="true" />
            <span>{{ counts.format(interactions.commentCount) }}</span>
          </button>
          <PostPhotoShare :post-id="postId" :photo="photo" :signed-in="Boolean(account)" />
        </div>
      </Teleport>
      <div v-if="account && (account.id === authorId || interactions.canDeletePost)" class="post-management">
        <NuxtLink v-if="account?.id === authorId" :to="`/publicaciones/${postId}/editar`" class="post-edit-link">
          <Pencil :size="16" aria-hidden="true" /> Editar
        </NuxtLink>
        <button
          v-if="interactions.canDeletePost && account"
          class="post-remove"
          type="button"
          :disabled="pending"
          @click="deletePost"
        >
          <Trash2 :size="16" aria-hidden="true" />
          Eliminar publicación
        </button>
      </div>

      <div :id="commentsId" v-show="!compact || commentsOpen">
        <h2 ref="commentsHeading" class="post-comments-title" tabindex="-1">Comentarios</h2>
        <form v-if="account" class="post-comment-form" @submit.prevent="submitComment">
          <label class="sr-only" :for="commentInputId">Escribe un comentario</label>
          <textarea
            :id="commentInputId"
            v-model="draft"
            rows="2"
            placeholder="Escribe un comentario"
            :maxlength="commentMaxLength"
            :disabled="pending"
            required
            @input="requestId = ''"
          />
          <button class="share-button" type="submit" :disabled="pending || !draft.trim()">Comentar</button>
        </form>
        <NuxtLink v-else class="post-login-link" :to="{ path: '/cuenta', query: { publicacion: postId } }">
          Inicia sesión para dar Me gusta o comentar
        </NuxtLink>

        <ul v-if="interactions.comments.length" class="post-comments">
          <li v-for="comment in interactions.comments" :key="comment.id" class="post-comment">
            <ProfileAvatar :src="comment.avatarUrl" />
            <div class="post-comment-content">
              <NuxtLink :to="`/idol/${comment.username}`">@{{ comment.username }}</NuxtLink>
              <p>{{ comment.body }}</p>
              <time :datetime="comment.createdAt">{{ dates.format(new Date(comment.createdAt)) }}</time>
            </div>
            <button
              v-if="account && (account.id === comment.profileId || interactions.canModerate)"
              type="button"
              class="post-remove"
              :disabled="pending"
              :aria-label="`Eliminar comentario de @${comment.username}`"
              @click="deleteComment(comment.id)"
            >
              <Trash2 :size="16" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <p v-else class="post-empty-comments">Aún no hay comentarios.</p>
        <button v-if="interactions.nextBefore" class="account-text-button" type="button" :disabled="pending" @click="loadMore">
          Ver más comentarios
        </button>
      </div>
    </template>
    <template v-else-if="loadError">
      <p class="account-error" role="alert">No se pudieron cargar los Me gusta y los comentarios.</p>
      <button class="share-button" type="button" @click="refresh()">Reintentar</button>
    </template>
    <p v-if="error" class="account-error" role="alert">{{ error }}</p>
  </section>
</template>
