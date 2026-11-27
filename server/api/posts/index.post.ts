import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { photoMaxBytes } from '#shared/types/account'
import { requireAccount } from '../../utils/accounts'
import { inputError, readLimitedBody, readText, requireAppRequest } from '../../utils/request-input'
import { mediaDirectory, useDatabase } from '../../utils/sqlite'
import { readPhotoBytes } from '../../utils/photo'
import { notifyFollowersOfPhoto } from '../../utils/push-notifications'

async function processPhoto(photo: File) {
  const bytes = await readPhotoBytes(photo)

  try {
    const source = sharp(bytes, { limitInputPixels: 50_000_000 }).autoOrient()
    const image = await source.resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer()
    const thumbnail = await sharp(image).resize(480, 480, { fit: 'cover' }).webp({ quality: 80 }).toBuffer()
    return { image, thumbnail }
  } catch {
    throw inputError(422, 'No se pudo procesar la foto. Prueba con otra imagen.')
  }
}

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  const account = await requireAccount(event)
  const contentType = getHeader(event, 'content-type')
  if (!contentType?.startsWith('multipart/form-data;')) throw inputError(415, 'Selecciona una foto para publicar.')

  const body = await readLimitedBody(event, photoMaxBytes + 16 * 1024)
  const form = await new Response(body, { headers: { 'content-type': contentType } }).formData().catch(() => {
    throw inputError(400, 'No se pudo leer la foto.')
  })
  const uploadId = form.get('uploadId')
  if (typeof uploadId !== 'string' || !/^[a-f0-9]{32}$/.test(uploadId)) {
    throw inputError(400, 'Vuelve a seleccionar la foto para publicarla.')
  }

  const db = await useDatabase(event)
  const findUpload = db.prepare('SELECT id FROM posts WHERE profile_id = ? AND upload_id = ?')
  const previous = findUpload.get(account.id, uploadId)
  if (previous) return { id: previous.id, username: account.username }

  const photo = form.get('photo')
  if (!(photo instanceof File) || photo.size === 0) throw inputError(400, 'Selecciona una foto para publicar.')
  if (photo.size > photoMaxBytes) throw inputError(413, 'La foto debe pesar como máximo 10 MB.')
  const caption = readText(form.get('caption'), 'Pie de foto', 1000)
  const altText = readText(form.get('altText'), 'Descripción de la imagen', 240) ?? `Foto de ${account.displayName}.`
  const { image, thumbnail } = await processPhoto(photo)
  const id = randomUUID()
  const imageKey = `${id}.webp`
  const thumbnailKey = `${id}-mini.webp`
  const directory = mediaDirectory(event)
  const imagePath = join(directory, imageKey)
  const thumbnailPath = join(directory, thumbnailKey)
  let saved = false

  try {
    await writeFile(imagePath, image, { flag: 'wx' })
    await writeFile(thumbnailPath, thumbnail, { flag: 'wx' })
    const result = db.prepare(`
      INSERT INTO posts (id, profile_id, image_key, thumbnail_key, alt_text, caption, published_at, upload_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (profile_id, upload_id) DO NOTHING
    `).run(id, account.id, imageKey, thumbnailKey, altText, caption, new Date().toISOString(), uploadId)
    saved = result.changes === 1
    if (saved) {
      setResponseStatus(event, 201)
      event.waitUntil(notifyFollowersOfPhoto(event, db, account, id).catch(() => {
        console.error('No se pudieron enviar las notificaciones de la publicación.', id)
      }))
    }
    return { id: saved ? id : findUpload.get(account.id, uploadId)?.id, username: account.username }
  } finally {
    if (!saved) {
      await Promise.allSettled([rm(imagePath, { force: true }), rm(thumbnailPath, { force: true })])
    }
  }
})
