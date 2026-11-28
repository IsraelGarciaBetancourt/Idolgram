import { postPhotoUrlPattern } from '#shared/types/photo-share'
import { requireAccount } from '../../../utils/accounts'
import { requirePublishedPost } from '../../../utils/post-interactions'
import { inputError, readAccountInput } from '../../../utils/request-input'

export default defineEventHandler(async (event) => {
  const account = await requireAccount(event)
  const { photoUrl, username, requestId } = await readAccountInput(event)
  if (typeof photoUrl !== 'string' || !postPhotoUrlPattern.test(photoUrl)
    || typeof username !== 'string' || !/^[a-z0-9_]{3,30}$/.test(username)
    || typeof requestId !== 'string' || !/^[a-f0-9]{32}$/.test(requestId)) {
    throw inputError(400, 'Revisa la foto y el destinatario.')
  }

  const { db, id } = await requirePublishedPost(event)
  const photoKey = photoUrl.slice('/media/'.length)
  const recipient = db.prepare(`
    SELECT a.profile_id AS id FROM accounts AS a JOIN profiles AS p ON p.id = a.profile_id
    WHERE p.username = ? AND a.profile_id <> ?
  `).get(username, account.id) as { id: string } | undefined
  if (!recipient) throw inputError(404, 'No encontramos esa cuenta.')

  const result = db.prepare(`
    INSERT INTO photo_shares (post_id, photo_key, sender_id, recipient_id, request_id, created_at)
    SELECT p.id, ?, ?, a.profile_id, ?, ? FROM posts AS p JOIN accounts AS a ON a.profile_id = ?
    WHERE p.id = ? AND p.published_at <= ?
      AND (p.image_key = ? OR EXISTS (SELECT 1 FROM post_photos WHERE post_id = p.id AND image_key = ?))
    ON CONFLICT (sender_id, request_id) DO NOTHING
  `)
  const now = new Date().toISOString()
  if (result.run(photoKey, account.id, requestId, now, recipient.id, id, now, photoKey, photoKey).changes === 1) {
    setResponseStatus(event, 201)
    return { ok: true }
  }

  const previous = db.prepare(`
    SELECT post_id AS postId, photo_key AS photoKey, recipient_id AS recipientId FROM photo_shares
    WHERE sender_id = ? AND request_id = ?
  `).get(account.id, requestId)
  if (previous?.postId === id && previous.photoKey === photoKey && previous.recipientId === recipient.id) return { ok: true }
  if (previous) throw inputError(409, 'Vuelve a intentar el envío.')
  throw inputError(404, 'Esta foto ya no está disponible.')
})
