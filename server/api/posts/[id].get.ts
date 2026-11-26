import { getPublicPost } from '../../utils/public-gallery'
import { postRouteId } from '../../utils/post-interactions'

export default defineEventHandler(async (event) => {
  const detail = await getPublicPost(event, postRouteId(event))
  if (!detail) {
    throw createError({ statusCode: 404, statusMessage: 'Publicación no encontrada' })
  }

  return detail
})
