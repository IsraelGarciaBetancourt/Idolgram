import { requireAccount } from '../../../utils/accounts'
import { getLikeState, requirePublishedPost } from '../../../utils/post-interactions'
import { inputError, readAccountInput } from '../../../utils/request-input'
import { broadcastUpdate } from '../../../utils/live-updates'

export default defineEventHandler(async (event) => {
  const account = await requireAccount(event)
  const { liked } = await readAccountInput(event)
  if (typeof liked !== 'boolean') throw inputError(400, 'El estado de Me gusta no es válido.')
  const { db, id } = await requirePublishedPost(event)
  const result = liked
    ? db.prepare('INSERT INTO post_likes (post_id, profile_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(id, account.id)
    : db.prepare('DELETE FROM post_likes WHERE post_id = ? AND profile_id = ?').run(id, account.id)
  const state = getLikeState(db, id, account.id)
  if (result.changes) broadcastUpdate({ type: 'like', postId: id, likeCount: state.likeCount })
  return state
})
