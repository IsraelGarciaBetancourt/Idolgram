import { postPhotoLimit } from '#shared/types/gallery'
import { requireAccount } from '../../utils/accounts'
import { requirePublishedPost } from '../../utils/post-interactions'
import { insertExtraPhotos, readPostPhotos, readPostUpload, storePostPhotos } from '../../utils/post-photos'
import { inputError, requireAppRequest } from '../../utils/request-input'

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  const account = await requireAccount(event)
  const { db, id, profileId } = await requirePublishedPost(event)
  if (profileId !== account.id) throw inputError(403, 'Solo puedes editar tus propias publicaciones.')

  const { form, uploadId } = await readPostUpload(event)
  const findBatch = db.prepare('SELECT 1 FROM post_photos WHERE post_id = ? AND batch_id = ?')
  const result = { id, username: account.username }
  if (findBatch.get(id, uploadId)) return result

  const photos = readPostPhotos(form)
  const lastPosition = db.prepare('SELECT COALESCE(MAX(position), 1) AS position FROM post_photos WHERE post_id = ?')
  const getPosition = () => Number(lastPosition.get(id)?.position)
  const checkCapacity = (position: number) => {
    if (position + photos.length > postPhotoLimit) {
      throw inputError(409, `Una publicación puede tener hasta ${postPhotoLimit} fotos.`)
    }
  }
  checkCapacity(getPosition())

  await storePostPhotos(event, photos, (stored) => {
    db.exec('BEGIN IMMEDIATE')
    try {
      if (findBatch.get(id, uploadId)) {
        db.exec('COMMIT')
        return false
      }
      if (!db.prepare('SELECT 1 FROM posts WHERE id = ?').get(id)) {
        throw inputError(404, 'Publicación no encontrada.')
      }
      const position = getPosition()
      checkCapacity(position)
      insertExtraPhotos(db, id, stored, position + 1, uploadId, `Foto de ${account.displayName}.`)
      db.exec('COMMIT')
      return true
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  })
  return result
})
