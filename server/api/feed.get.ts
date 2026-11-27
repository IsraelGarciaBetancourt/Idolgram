import type { FeedPost, HomeFeed, ProfileSummary } from '#shared/types/gallery'
import { currentAccount } from '../utils/accounts'
import { demoProfile } from '../utils/demo-gallery'
import { published } from '../utils/public-gallery'
import { inputError } from '../utils/request-input'
import { useDatabase } from '../utils/sqlite'
import { withPostPhotos } from '../utils/post-photos'

const pageSize = 12
const profileColumns = `
  p.username, p.display_name AS displayName, p.group_name AS groupName,
  '/media/' || p.avatar_key AS avatarUrl, p.is_official AS isOfficial
`

type FeedRow = Omit<FeedPost, 'author' | 'liked' | 'photos'> & ProfileSummary & { liked: number }

function serializeProfile(profile: ProfileSummary): ProfileSummary {
  const { username, displayName, groupName, avatarUrl, isOfficial } = profile
  return { username, displayName, groupName, avatarUrl, isOfficial: Boolean(isOfficial) }
}

export default defineEventHandler(async (event): Promise<HomeFeed> => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { cursor } = getQuery(event)
  const parsed = typeof cursor === 'string' && /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z)\|([a-f0-9-]{36})$/.exec(cursor)
  if (cursor !== undefined && !parsed) throw inputError(400, 'No se pudo cargar la siguiente página.')

  const account = await currentAccount(event)
  const db = await useDatabase(event)
  const rows = db.prepare(`
    SELECT f.id, f.profile_id AS profileId, f.alt_text AS altText, f.caption, f.published_at AS publishedAt,
      '/media/' || f.image_key AS imageUrl, '/media/' || f.thumbnail_key AS thumbnailUrl,
      ${profileColumns},
      (SELECT COUNT(*) FROM post_likes WHERE post_id = f.id) AS likeCount,
      (SELECT COUNT(*) FROM post_comments WHERE post_id = f.id) AS commentCount,
      EXISTS(SELECT 1 FROM post_likes WHERE post_id = f.id AND profile_id = ?) AS liked
    FROM posts AS f JOIN profiles AS p ON p.id = f.profile_id
    WHERE ${published}
      AND ${account ? '(f.profile_id = ? OR EXISTS (SELECT 1 FROM profile_follows WHERE follower_id = ? AND followed_id = f.profile_id))' : 'f.profile_id <> ?'}
      ${parsed ? 'AND (f.published_at, f.id) < (?, ?)' : ''}
    ORDER BY f.published_at DESC, f.id DESC
    LIMIT ?
  `).all(account?.id ?? null, ...(account ? [account.id, account.id] : [demoProfile.id]), ...(parsed ? [parsed[1]!, parsed[2]!] : []), pageSize + 1) as unknown as FeedRow[]

  const posts = withPostPhotos(db, rows.slice(0, pageSize).map((row) => {
    const { id, profileId, altText, caption, publishedAt, imageUrl, thumbnailUrl, likeCount, commentCount, liked } = row
    return { id, profileId, altText, caption, publishedAt, imageUrl, thumbnailUrl, likeCount, commentCount, liked: Boolean(liked), author: serializeProfile(row) }
  }))
  const last = posts.at(-1)
  const nextCursor = rows.length > pageSize && last ? `${last.publishedAt}|${last.id}` : null
  if (parsed) return { posts, nextCursor, activeProfiles: [], suggestions: [] }

  const activeProfiles = db.prepare(`
    SELECT ${profileColumns}
    FROM profiles AS p JOIN posts AS f ON f.profile_id = p.id
    WHERE p.id <> ? AND ${published}
    GROUP BY p.id ORDER BY MAX(f.published_at) DESC, p.username
    LIMIT 10
  `).all(demoProfile.id) as unknown as ProfileSummary[]
  const suggestions = db.prepare(`
    SELECT ${profileColumns}
    FROM profiles AS p WHERE p.id <> ? AND p.id <> ?
      AND NOT EXISTS (SELECT 1 FROM profile_follows WHERE follower_id = ? AND followed_id = p.id)
    ORDER BY p.is_official DESC, p.display_name COLLATE NOCASE, p.username
    LIMIT 5
  `).all(demoProfile.id, account?.id ?? '', account?.id ?? '') as unknown as ProfileSummary[]

  return { posts, nextCursor, activeProfiles: activeProfiles.map(serializeProfile), suggestions: suggestions.map(serializeProfile) }
})
