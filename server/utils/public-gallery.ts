import type { H3Event } from 'h3'
import type { IdolProfile, PhotoPost, PostDetail, ProfileGallery } from '#shared/types/gallery'
import { useDatabase } from './sqlite'
import { withPostPhotos } from './post-photos'

const profileColumns = `
  id, username, display_name AS displayName, group_name AS groupName, role, bio,
  '/media/' || avatar_key AS avatarUrl, is_official AS isOfficial
`
const postColumns = `
  id, profile_id AS profileId, alt_text AS altText, caption, published_at AS publishedAt,
  '/media/' || image_key AS imageUrl, '/media/' || thumbnail_key AS thumbnailUrl
`
export const published = "published_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')"

export async function getPublicProfile(event: H3Event, username: string): Promise<ProfileGallery | null> {
  const db = await useDatabase(event)
  const profile = db.prepare(`
    SELECT ${profileColumns} FROM profiles WHERE username = ?
  `).get(username) as unknown as IdolProfile | undefined

  if (!profile) return null

  const posts = db.prepare(`
    SELECT ${postColumns} FROM posts
    WHERE profile_id = ? AND ${published}
    ORDER BY published_at DESC, id DESC
  `).all(profile.id) as unknown as PhotoPost[]

  return { profile: { ...profile, isOfficial: Boolean(profile.isOfficial) }, posts: withPostPhotos(db, posts), totalPosts: posts.length }
}

export async function getPublicPost(event: H3Event, id: string): Promise<PostDetail | null> {
  const db = await useDatabase(event)
  const post = db.prepare(`
    SELECT ${postColumns} FROM posts WHERE id = ? AND ${published}
  `).get(id) as unknown as PhotoPost | undefined

  if (!post) return null

  const profile = db.prepare(`
    SELECT ${profileColumns} FROM profiles WHERE id = ?
  `).get(post.profileId) as unknown as IdolProfile | undefined

  return profile ? { post: withPostPhotos(db, [post])[0]!, profile: { ...profile, isOfficial: Boolean(profile.isOfficial) } } : null
}

export async function isPublicMedia(event: H3Event, key: string): Promise<boolean> {
  const db = await useDatabase(event)
  const result = db.prepare(`
    SELECT 1 FROM profiles WHERE avatar_key = ?
    UNION ALL
    SELECT 1 FROM posts WHERE ${published} AND (image_key = ? OR thumbnail_key = ?)
    UNION ALL
    SELECT 1 FROM post_photos AS photo JOIN posts AS post ON post.id = photo.post_id
    WHERE ${published} AND (photo.image_key = ? OR photo.thumbnail_key = ?)
    LIMIT 1
  `).get(key, key, key, key, key)

  return Boolean(result)
}
