import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isPublicMedia } from '../../utils/public-gallery'
import { mediaDirectory } from '../../utils/sqlite'

export default defineEventHandler(async (event) => {
  const key = getRouterParam(event, 'key')
  const missing = () => createError({ statusCode: 404, statusMessage: 'Imagen no encontrada' })

  if (!key || !/^[a-z0-9_-]{1,100}\.webp$/.test(key) || !await isPublicMedia(event, key)) {
    throw missing()
  }

  try {
    const image = await readFile(join(mediaDirectory(event), key))
    setResponseHeader(event, 'Content-Type', 'image/webp')
    setResponseHeader(event, 'Cache-Control', 'no-cache')
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
    return image
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw missing()
    throw error
  }
})
