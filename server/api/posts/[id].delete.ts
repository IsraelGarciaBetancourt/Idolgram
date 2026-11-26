import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { requireAccount } from '../../utils/accounts'
import { isModerator, requirePublishedPost } from '../../utils/post-interactions'
import { inputError, requireAppRequest } from '../../utils/request-input'
import { mediaDirectory } from '../../utils/sqlite'

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  const account = await requireAccount(event)
  const post = await requirePublishedPost(event)
  if (post.profileId !== account.id && !isModerator(event, account.id)) {
    throw inputError(403, 'No tienes permiso para eliminar esta publicación.')
  }

  const directory = mediaDirectory(event)
  const referencesMedia = post.db.prepare(`
    SELECT 1 FROM profiles WHERE avatar_key = ?
    UNION ALL
    SELECT 1 FROM posts WHERE image_key = ? OR thumbnail_key = ?
    LIMIT 1
  `)
  post.db.prepare('DELETE FROM posts WHERE id = ?').run(post.id)
  const keys = new Set([post.imageKey, post.thumbnailKey])
  for (const key of keys) {
    if (!/^[a-z0-9_-]{1,100}\.webp$/.test(key) || referencesMedia.get(key, key, key)) continue
    await rm(join(directory, key), { force: true }).catch((error) => {
      console.error('No se pudo eliminar el archivo de una publicación', error)
    })
  }
  return { ok: true }
})
