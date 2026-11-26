import { getPublicProfile } from '../utils/public-gallery'

export default defineEventHandler(async (event) => {
  const { defaultProfile } = useRuntimeConfig(event)
  const profile = await getPublicProfile(event, defaultProfile)
  return sendRedirect(event, profile ? `/idol/${encodeURIComponent(defaultProfile)}` : '/buscar', 302)
})
