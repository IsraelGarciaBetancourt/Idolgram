import { randomUUID } from 'node:crypto'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { H3Event } from 'h3'
import sharp from 'sharp'
import { photoMaxBytes } from '#shared/types/account'
import { postPhotoBatchMaxBytes, postPhotoLimit } from '#shared/types/gallery'
import type { PhotoPost, PostPhoto } from '#shared/types/gallery'
import { readPhotoBytes } from './photo'
import { inputError, readLimitedBody } from './request-input'
import { mediaDirectory } from './sqlite'

type StoredPhoto = { imageKey: string, thumbnailKey: string }

export function withPostPhotos<T extends PhotoPost>(db: DatabaseSync, posts: T[]): (T & { photos: PostPhoto[] })[] {
  if (!posts.length) return []
  const rows = db.prepare(`
    SELECT post_id AS postId, '/media/' || image_key AS imageUrl,
      '/media/' || thumbnail_key AS thumbnailUrl, alt_text AS altText
    FROM post_photos WHERE post_id IN (SELECT value FROM json_each(?)) ORDER BY post_id, position
  `).all(JSON.stringify(posts.map(post => post.id))) as unknown as (PostPhoto & { postId: string })[]

  const extras = new Map<string, PostPhoto[]>()
  for (const { postId, ...photo } of rows) {
    const photos = extras.get(postId) ?? []
    photos.push(photo)
    extras.set(postId, photos)
  }
  return posts.map(post => ({
    ...post,
    photos: [{ imageUrl: post.imageUrl, thumbnailUrl: post.thumbnailUrl, altText: post.altText }, ...(extras.get(post.id) ?? [])],
  }))
}

export async function readPostUpload(event: H3Event) {
  const contentType = getHeader(event, 'content-type')
  if (!contentType?.startsWith('multipart/form-data;')) throw inputError(415, 'Selecciona fotos para subir.')
  const body = await readLimitedBody(event, postPhotoBatchMaxBytes + 64 * 1024)
  const form = await new Response(body, { headers: { 'content-type': contentType } }).formData().catch(() => {
    throw inputError(400, 'No se pudieron leer las fotos.')
  })
  const uploadId = form.get('uploadId')
  if (typeof uploadId !== 'string' || !/^[a-f0-9]{32}$/.test(uploadId)) {
    throw inputError(400, 'Vuelve a seleccionar las fotos para subirlas.')
  }
  return { form, uploadId }
}

export function readPostPhotos(form: FormData): File[] {
  const photos = form.getAll('photo')
  if (!photos.length || photos.length > postPhotoLimit) {
    throw inputError(400, `Selecciona entre 1 y ${postPhotoLimit} fotos.`)
  }
  const files = photos.map((photo) => {
    if (!(photo instanceof File) || !photo.size) throw inputError(400, 'Selecciona archivos de imagen válidos.')
    if (photo.size > photoMaxBytes) throw inputError(413, 'Cada foto puede pesar hasta 10 MB.')
    return photo
  })
  if (files.reduce((total, file) => total + file.size, 0) > postPhotoBatchMaxBytes) {
    throw inputError(413, 'Puedes subir hasta 40 MB de fotos por vez.')
  }
  return files
}

async function processPhoto(file: File) {
  const bytes = await readPhotoBytes(file)
  try {
    const image = await sharp(bytes, { limitInputPixels: 50_000_000 }).autoOrient()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer()
    const thumbnail = await sharp(image).resize(480, 480, { fit: 'cover' }).webp({ quality: 80 }).toBuffer()
    return { image, thumbnail }
  } catch {
    throw inputError(422, 'No se pudo procesar una de las fotos. Prueba con otra imagen.')
  }
}

export async function storePostPhotos(event: H3Event, files: File[], save: (photos: StoredPhoto[]) => boolean) {
  const directory = mediaDirectory(event)
  const paths: string[] = []
  const photos: StoredPhoto[] = []
  let saved = false
  try {
    for (const file of files) {
      const { image, thumbnail } = await processPhoto(file)
      const id = randomUUID()
      const imageKey = `${id}.webp`
      const thumbnailKey = `${id}-mini.webp`
      const imagePath = join(directory, imageKey)
      const thumbnailPath = join(directory, thumbnailKey)
      paths.push(imagePath)
      await writeFile(imagePath, image, { flag: 'wx' })
      paths.push(thumbnailPath)
      await writeFile(thumbnailPath, thumbnail, { flag: 'wx' })
      photos.push({ imageKey, thumbnailKey })
    }
    saved = save(photos)
    return saved
  } finally {
    if (!saved) await Promise.allSettled(paths.map(path => rm(path, { force: true })))
  }
}

export function insertExtraPhotos(db: DatabaseSync, id: string, photos: StoredPhoto[], position: number, batchId: string, altText: string) {
  const insert = db.prepare(`
    INSERT INTO post_photos (post_id, position, image_key, thumbnail_key, alt_text, batch_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  for (const photo of photos) insert.run(id, position++, photo.imageKey, photo.thumbnailKey, altText, batchId)
}
