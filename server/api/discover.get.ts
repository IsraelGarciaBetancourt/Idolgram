import type { Discovery, DiscoveryPhoto, DiscoveryProfile } from '#shared/types/gallery'
import { currentAccount } from '../utils/accounts'
import { published } from '../utils/public-gallery'
import { inputError, readText } from '../utils/request-input'
import { normalizeProfileSearch, useDatabase } from '../utils/sqlite'

const pageSize = 24
const profileMatch = 'instr(p.username, ?) > 0 OR instr(profile_search_key(p.display_name), ?) > 0 OR instr(profile_search_key(p.group_name), ?) > 0'
const photoColumns = "f.id, f.alt_text AS altText, '/media/' || f.thumbnail_key AS thumbnailUrl, p.username"

export default defineEventHandler(async (event): Promise<Discovery> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { q, cursor } = getQuery(event)
  const query = normalizeProfileSearch(readText(q, 'Búsqueda', 80)?.replace(/^@/, '').trim())
  const match = typeof cursor === 'string' && /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z)\|([a-f0-9-]{36})$/.exec(cursor)
  if (cursor !== undefined && !match) throw inputError(400, 'No se pudo cargar la siguiente página.')

  const db = await useDatabase(event)
  const rows = db.prepare(`
    SELECT ${photoColumns}, f.published_at AS publishedAt
    FROM posts AS f JOIN profiles AS p ON p.id = f.profile_id
    WHERE ${published}
      ${query ? `AND (${profileMatch} OR instr(profile_search_key(f.caption), ?) > 0)` : ''}
      ${match ? 'AND (f.published_at, f.id) < (?, ?)' : ''}
    ORDER BY f.published_at DESC, f.id DESC
    LIMIT ?
  `).all(...(query ? [query, query, query, query] : []), ...(match ? [match[1]!, match[2]!] : []), pageSize + 1) as unknown as (DiscoveryPhoto & { publishedAt: string })[]
  const page = rows.slice(0, pageSize)
  const last = page.at(-1)
  const posts = page.map(({ id, altText, thumbnailUrl, username }) => ({ id, altText, thumbnailUrl, username }))
  const nextCursor = rows.length > pageSize && last ? `${last.publishedAt}|${last.id}` : null

  if (!query || match) return { profiles: [], featuredPhotos: [], posts, nextCursor }

  const account = await currentAccount(event)
  const profiles = db.prepare(`
    SELECT p.username, p.display_name AS displayName, p.group_name AS groupName, p.bio,
      '/media/' || p.avatar_key AS avatarUrl, p.is_official AS isOfficial,
      (SELECT COUNT(*) FROM profile_follows WHERE followed_id = p.id) AS followerCount,
      EXISTS(SELECT 1 FROM profile_follows WHERE follower_id = ? AND followed_id = p.id) AS following
    FROM profiles AS p
    WHERE ${profileMatch}
    ORDER BY (p.username = ?) DESC, (profile_search_key(p.display_name) = ?) DESC,
      (instr(p.username, ?) = 1) DESC, p.is_official DESC, p.display_name COLLATE NOCASE, p.username
    LIMIT 30
  `).all(account?.id ?? null, query, query, query, query, query, query) as unknown as DiscoveryProfile[]
  const featured = profiles[0]
  const featuredPhotos = featured ? db.prepare(`
    SELECT ${photoColumns} FROM profiles AS p JOIN posts AS f ON f.profile_id = p.id
    WHERE p.username = ? AND ${published}
    ORDER BY f.published_at DESC, f.id DESC LIMIT 3
  `).all(featured.username) as unknown as DiscoveryPhoto[] : []

  return {
    profiles: profiles.map(profile => ({ ...profile, isOfficial: Boolean(profile.isOfficial), following: Boolean(profile.following) })),
    featuredPhotos,
    posts,
    nextCursor,
  }
})
