import { currentAccount } from '../../../utils/accounts'
import { getComments, getLikeState, isModerator, requirePublishedPost } from '../../../utils/post-interactions'
import { inputError } from '../../../utils/request-input'
import { commentCount } from '../../../utils/live-updates'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const cursor = getQuery(event).before
  const before = typeof cursor === 'string' && /^\d+$/.test(cursor) ? Number(cursor) : null
  if (cursor !== undefined && (before === null || !Number.isSafeInteger(before) || before < 1)) {
    throw inputError(400, 'No se pudo cargar la siguiente página de comentarios.')
  }

  const account = await currentAccount(event)
  const post = await requirePublishedPost(event)
  const canModerate = isModerator(event, account?.id)
  return {
    ...getLikeState(post.db, post.id, account?.id ?? null),
    ...getComments(post.db, post.id, before),
    commentCount: commentCount(post.db, post.id),
    canModerate,
    canDeletePost: canModerate || post.profileId === account?.id,
  }
})
