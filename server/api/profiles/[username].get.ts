import { getPublicProfile } from '../../utils/public-gallery'

export default defineEventHandler(async (event) => {
  const username = getRouterParam(event, 'username')?.toLowerCase()
  if (!username || !/^[a-z0-9_]{3,30}$/.test(username)) {
    throw createError({ statusCode: 404, statusMessage: 'Perfil no encontrado' })
  }

  const gallery = await getPublicProfile(event, username)
  if (!gallery) {
    throw createError({ statusCode: 404, statusMessage: 'Perfil no encontrado' })
  }

  return gallery
})
