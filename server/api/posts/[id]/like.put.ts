import { requireAccount } from '../../../utils/accounts'
import { getLikeState, requirePublishedPost } from '../../../utils/post-interactions'
import { inputError, readAccountInput } from '../../../utils/request-input'

export default defineEventHandler(async (event) => {
  const account = await requireAccount(event)
  const { liked } = await readAccountInput(event)
  if (typeof liked !== 'boolean') throw inputError(400, 'El estado de Me gusta no es válido.')
  const { db, id } = await requirePublishedPost(event)
  if (liked) {
    db.prepare('INSERT INTO post_likes (post_id, profile_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(id, account.id)
  } else {
    db.prepare('DELETE FROM post_likes WHERE post_id = ? AND profile_id = ?').run(id, account.id)
  }
  return getLikeState(db, id, account.id)
})
