import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { photoMaxBytes } from '#shared/types/account'
import { requireAccount } from '../../utils/accounts'
import { readPhotoBytes } from '../../utils/photo'
import { inputError, readLimitedBody, requireAppRequest } from '../../utils/request-input'
import { mediaDirectory, useDatabase } from '../../utils/sqlite'

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  const account = await requireAccount(event)
  const contentType = getHeader(event, 'content-type')
  if (!contentType?.startsWith('multipart/form-data;')) throw inputError(415, 'Selecciona una foto de perfil.')
  const body = await readLimitedBody(event, photoMaxBytes + 16 * 1024)
  const form = await new Response(body, { headers: { 'content-type': contentType } }).formData().catch(() => {
    throw inputError(400, 'No se pudo leer la foto.')
  })
  const photo = form.get('photo')
  if (!(photo instanceof File) || !photo.size) throw inputError(400, 'Selecciona una foto de perfil.')
  if (photo.size > photoMaxBytes) throw inputError(413, 'La foto debe pesar como máximo 10 MB.')

  const bytes = await readPhotoBytes(photo)
  let image: Buffer
  try {
    image = await sharp(bytes, { limitInputPixels: 50_000_000 })
      .autoOrient()
      .resize(480, 480, { fit: 'cover' })
      .webp({ quality: 86 })
      .toBuffer()
  } catch {
    throw inputError(422, 'No se pudo procesar la foto. Prueba con otra imagen.')
  }

  const db = await useDatabase(event)
  const directory = mediaDirectory(event)
  const key = `avatar-${randomUUID()}.webp`
  const imagePath = join(directory, key)
  await writeFile(imagePath, image, { flag: 'wx' })

  let previous: string | null = null
  try {
    db.exec('BEGIN IMMEDIATE')
    const profile = db.prepare('SELECT avatar_key FROM profiles WHERE id = ?').get(account.id)
    if (!profile) throw inputError(404, 'Perfil no encontrado.')
    previous = profile.avatar_key as string | null
    db.prepare('UPDATE profiles SET avatar_key = ? WHERE id = ?').run(key, account.id)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    await rm(imagePath, { force: true })
    throw error
  }

  if (previous && /^avatar-[a-f0-9-]{36}\.webp$/.test(previous)) {
    const references = db.prepare(`
      SELECT 1 FROM profiles WHERE avatar_key = ?
      UNION ALL SELECT 1 FROM posts WHERE image_key = ? OR thumbnail_key = ? LIMIT 1
    `).get(previous, previous, previous)
    if (!references) {
      await rm(join(directory, previous), { force: true }).catch(error => console.error('No se pudo eliminar la foto anterior', error))
    }
  }
  return { avatarUrl: `/media/${key}` }
})
