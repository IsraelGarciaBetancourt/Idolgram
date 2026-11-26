import type { ProfileSummary } from '#shared/types/gallery'
import { readText } from '../../utils/request-input'
import { normalizeProfileSearch, useDatabase } from '../../utils/sqlite'

export default defineEventHandler(async (event) => {
  const input = readText(getQuery(event).q, 'Búsqueda', 80)
  const query = normalizeProfileSearch(input?.replace(/^@/, '').trim())
  if (!query) return { profiles: [] }

  const db = await useDatabase(event)
  const profiles = db.prepare(`
    SELECT username, display_name AS displayName, group_name AS groupName, '/media/' || avatar_key AS avatarUrl,
      is_official AS isOfficial
    FROM profiles
    WHERE instr(username, ?) > 0
      OR instr(profile_search_key(display_name), ?) > 0
      OR instr(profile_search_key(group_name), ?) > 0
    ORDER BY username = ? DESC, instr(username, ?) = 1 DESC, display_name COLLATE NOCASE, username
    LIMIT 30
  `).all(query, query, query, query, query) as unknown as ProfileSummary[]

  return { profiles: profiles.map(profile => ({ ...profile, isOfficial: Boolean(profile.isOfficial) })) }
})
