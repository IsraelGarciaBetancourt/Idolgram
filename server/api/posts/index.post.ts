import { randomUUID } from 'node:crypto'
import { requireAccount } from '../../utils/accounts'
import { readText, requireAppRequest } from '../../utils/request-input'
import { useDatabase } from '../../utils/sqlite'
import { insertExtraPhotos, readPostPhotos, readPostUpload, storePostPhotos } from '../../utils/post-photos'
import { notifyFollowersOfPhoto } from '../../utils/push-notifications'

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  const account = await requireAccount(event)
  const { form, uploadId } = await readPostUpload(event)
  const db = await useDatabase(event)
  const findUpload = db.prepare('SELECT id FROM posts WHERE profile_id = ? AND upload_id = ?')
  const previous = findUpload.get(account.id, uploadId)
  if (previous) return { id: previous.id, username: account.username }

  const photos = readPostPhotos(form)
  const caption = readText(form.get('caption'), 'Pie de foto', 1000)
  const altText = readText(form.get('altText'), 'Descripción de la imagen', 240) ?? `Foto de ${account.displayName}.`
  const id = randomUUID()

  const saved = await storePostPhotos(event, photos, ([cover, ...extraPhotos]) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = db.prepare(`
        INSERT INTO posts (id, profile_id, image_key, thumbnail_key, alt_text, caption, published_at, upload_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (profile_id, upload_id) DO NOTHING
      `).run(id, account.id, cover!.imageKey, cover!.thumbnailKey, altText, caption, new Date().toISOString(), uploadId)
      if (result.changes) insertExtraPhotos(db, id, extraPhotos, 2, uploadId, altText)
      db.exec('COMMIT')
      return Boolean(result.changes)
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  })

  if (saved) {
    setResponseStatus(event, 201)
    event.waitUntil(notifyFollowersOfPhoto(event, db, account, id).catch(() => {
      console.error('No se pudieron enviar las notificaciones de la publicación.', id)
    }))
  }
  return { id: saved ? id : findUpload.get(account.id, uploadId)?.id, username: account.username }
})
