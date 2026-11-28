import type { ReceivedPhoto, ReceivedPhotosPage } from '#shared/types/photo-share'
import type { PostPhoto } from '#shared/types/gallery'
import { requireAccount } from '../../utils/accounts'
import { inputError } from '../../utils/request-input'
import { useDatabase } from '../../utils/sqlite'

type ShareRow = Omit<ReceivedPhoto, 'photo'> & { imageUrl: string | null, thumbnailUrl: string | null, altText: string | null }

export default defineEventHandler(async (event): Promise<ReceivedPhotosPage> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const account = await requireAccount(event)
  const cursor = getQuery(event).before
  const before = cursor === undefined ? Number.MAX_SAFE_INTEGER : typeof cursor === 'string' && /^\d+$/.test(cursor) ? Number(cursor) : 0
  if (!Number.isSafeInteger(before) || before < 1) {
    throw inputError(400, 'No se pudo cargar la siguiente página de fotos.')
  }

  const db = await useDatabase(event)
  const pageSize = 24
  const rows = db.prepare(`
    WITH inbox AS (
      SELECT * FROM photo_shares WHERE recipient_id = ? AND id < ? ORDER BY id DESC LIMIT ?
    )
    SELECT s.id, s.post_id AS postId, s.created_at AS createdAt, sender.username AS senderUsername,
      '/media/' || sender.avatar_key AS senderAvatarUrl,
      '/media/' || CASE WHEN p.image_key = s.photo_key THEN p.image_key ELSE extra.image_key END AS imageUrl,
      '/media/' || CASE WHEN p.image_key = s.photo_key THEN p.thumbnail_key ELSE extra.thumbnail_key END AS thumbnailUrl,
      CASE WHEN p.image_key = s.photo_key THEN p.alt_text ELSE extra.alt_text END AS altText
    FROM inbox AS s
    JOIN profiles AS sender ON sender.id = s.sender_id
    LEFT JOIN posts AS p ON p.id = s.post_id AND p.published_at <= ?
    LEFT JOIN post_photos AS extra ON extra.post_id = p.id AND extra.image_key = s.photo_key
    ORDER BY s.id DESC
  `).all(account.id, before, pageSize + 1, new Date().toISOString()) as unknown as ShareRow[]
  const shares = rows.slice(0, pageSize).map(({ imageUrl, thumbnailUrl, altText, ...share }) => ({
    ...share,
    photo: imageUrl && thumbnailUrl && altText !== null ? { imageUrl, thumbnailUrl, altText } satisfies PostPhoto : null,
  }))
  return { shares, nextBefore: rows.length > pageSize ? shares.at(-1)!.id : null }
})
