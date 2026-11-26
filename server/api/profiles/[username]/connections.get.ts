import type { ProfileSummary } from '#shared/types/gallery'
import { followTarget } from '../../../utils/follows'
import { inputError } from '../../../utils/request-input'

export default defineEventHandler(async (event) => {
  const { type, after } = getQuery(event)
  if (type !== 'followers' && type !== 'following') throw inputError(400, 'Lista no válida.')
  if (after !== undefined && (typeof after !== 'string' || !/^[a-z0-9_]{3,30}$/.test(after))) {
    throw inputError(400, 'No se pudo cargar la siguiente página.')
  }
  const { db, id } = await followTarget(event)
  const join = type === 'followers' ? 'p.id = f.follower_id' : 'p.id = f.followed_id'
  const filter = type === 'followers' ? 'f.followed_id' : 'f.follower_id'
  const rows = db.prepare(`
    SELECT p.username, p.display_name AS displayName, p.group_name AS groupName,
      '/media/' || p.avatar_key AS avatarUrl, p.is_official AS isOfficial
    FROM profile_follows f JOIN profiles p ON ${join}
    WHERE ${filter} = ? AND p.username > ? COLLATE NOCASE
    ORDER BY p.username COLLATE NOCASE LIMIT 31
  `).all(id, after ?? '') as unknown as ProfileSummary[]
  const profiles = rows.slice(0, 30).map(profile => ({ ...profile, isOfficial: Boolean(profile.isOfficial) }))
  return { profiles, nextAfter: rows.length > 30 ? profiles.at(-1)!.username : null }
})
