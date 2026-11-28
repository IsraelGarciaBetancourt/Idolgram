import { commentMaxLength } from '#shared/types/gallery'
import { requireAccount } from '../../../../utils/accounts'
import { getSubmittedComment, requirePublishedPost } from '../../../../utils/post-interactions'
import { inputError, readAccountInput, readText } from '../../../../utils/request-input'
import { broadcastUpdate, commentCount } from '../../../../utils/live-updates'

export default defineEventHandler(async (event) => {
  const account = await requireAccount(event)
  const { body, requestId } = await readAccountInput(event)
  const comment = readText(body, 'Comentario', commentMaxLength, true)
  if (typeof requestId !== 'string' || !/^[a-f0-9]{32}$/.test(requestId)) {
    throw inputError(400, 'No se pudo identificar el comentario.')
  }

  const { db, id } = await requirePublishedPost(event)
  const result = db.prepare(`
    INSERT INTO post_comments (post_id, profile_id, request_id, body, created_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT (post_id, profile_id, request_id) DO NOTHING
  `).run(id, account.id, requestId, comment, new Date().toISOString())
  const savedComment = getSubmittedComment(db, id, account.id, requestId)
  const count = commentCount(db, id)
  if (result.changes === 1) {
    setResponseStatus(event, 201)
    broadcastUpdate({ type: 'comment', postId: id, comment: savedComment, commentCount: count })
  }
  return { ...savedComment, commentCount: count }
})
