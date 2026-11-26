import type { DatabaseSync } from 'node:sqlite'
import type { H3Event } from 'h3'
import type { FollowState } from '#shared/types/gallery'
import { inputError } from './request-input'
import { useDatabase } from './sqlite'

export async function followTarget(event: H3Event) {
  const username = getRouterParam(event, 'username')?.toLowerCase()
  if (!username || !/^[a-z0-9_]{3,30}$/.test(username)) throw inputError(404, 'Perfil no encontrado.')
  const db = await useDatabase(event)
  const profile = db.prepare('SELECT id FROM profiles WHERE username = ?').get(username)
  if (!profile) throw inputError(404, 'Perfil no encontrado.')
  return { db, id: String(profile.id) }
}

export function followState(db: DatabaseSync, profileId: string, viewerId: string | null): FollowState {
  const row = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM profile_follows WHERE followed_id = ?) AS followerCount,
      (SELECT COUNT(*) FROM profile_follows WHERE follower_id = ?) AS followingCount,
      EXISTS(SELECT 1 FROM profile_follows WHERE follower_id = ? AND followed_id = ?) AS following
  `).get(profileId, profileId, viewerId, profileId)!
  return { followerCount: Number(row.followerCount), followingCount: Number(row.followingCount), following: Boolean(row.following) }
}
