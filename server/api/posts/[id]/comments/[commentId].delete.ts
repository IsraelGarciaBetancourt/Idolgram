import { requireAccount } from '../../../../utils/accounts'
import { isModerator, requirePublishedPost } from '../../../../utils/post-interactions'
import { inputError, requireAppRequest } from '../../../../utils/request-input'
import { broadcastUpdate, commentCount } from '../../../../utils/live-updates'

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  const account = await requireAccount(event)
  const parameter = getRouterParam(event, 'commentId')
  const commentId = parameter && /^\d+$/.test(parameter) ? Number(parameter) : 0
  if (!Number.isSafeInteger(commentId) || commentId < 1) {
    throw inputError(404, 'Comentario no encontrado.')
  }
  const { db, id } = await requirePublishedPost(event)
  const comment = db.prepare('SELECT profile_id FROM post_comments WHERE id = ? AND post_id = ?').get(commentId, id)
  if (comment && comment.profile_id !== account.id && !isModerator(event, account.id)) {
    throw inputError(403, 'No tienes permiso para eliminar este comentario.')
  }
  const result = db.prepare('DELETE FROM post_comments WHERE id = ? AND post_id = ?').run(commentId, id)
  const count = commentCount(db, id)
  if (result.changes) broadcastUpdate({ type: 'comment-deleted', postId: id, commentId, commentCount: count })
  return { ok: true, commentCount: count }
})
