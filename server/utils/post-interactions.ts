import type { H3Event } from 'h3'
import type { DatabaseSync } from 'node:sqlite'
import type { PostComment, PostLikeState } from '#shared/types/gallery'
import { inputError } from './request-input'
import { published } from './public-gallery'
import { useDatabase } from './sqlite'

export function postRouteId(event: H3Event) {
  const id = getRouterParam(event, 'id')?.toLowerCase()
  if (!id || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) {
    throw inputError(404, 'Publicación no encontrada.')
  }
  return id
}

export async function requirePublishedPost(event: H3Event) {
  const id = postRouteId(event)
  const db = await useDatabase(event)
  const post = db.prepare(`
    SELECT profile_id AS profileId, image_key AS imageKey, thumbnail_key AS thumbnailKey
    FROM posts WHERE id = ? AND ${published}
  `).get(id) as { profileId: string, imageKey: string, thumbnailKey: string } | undefined

  if (!post) throw inputError(404, 'Publicación no encontrada.')
  return { db, id, ...post }
}

export function isModerator(event: H3Event, profileId: string | undefined) {
  return Boolean(profileId && profileId === useRuntimeConfig(event).moderatorProfileId)
}

export function getLikeState(db: DatabaseSync, postId: string, profileId: string | null): PostLikeState {
  const result = db.prepare(`
    SELECT COUNT(*) AS likeCount, COALESCE(MAX(profile_id = ?), 0) AS liked
    FROM post_likes WHERE post_id = ?
  `).get(profileId, postId)!
  return { likeCount: Number(result.likeCount), liked: Boolean(result.liked) }
}

const commentFields = `
  c.id, c.profile_id AS profileId, p.username, '/media/' || p.avatar_key AS avatarUrl,
  c.body, c.created_at AS createdAt
`

export function getComments(db: DatabaseSync, postId: string, before: number | null) {
  const pageSize = 30
  const rows = db.prepare(`
    SELECT ${commentFields} FROM post_comments AS c JOIN profiles AS p ON p.id = c.profile_id
    WHERE c.post_id = ? AND c.id <= ? ORDER BY c.id DESC LIMIT ?
  `).all(postId, before === null ? Number.MAX_SAFE_INTEGER : before - 1, pageSize + 1) as unknown as PostComment[]
  const comments = rows.slice(0, pageSize)
  return { comments, nextBefore: rows.length > pageSize ? comments[pageSize - 1]!.id : null }
}

export function getSubmittedComment(db: DatabaseSync, postId: string, profileId: string, requestId: string) {
  return db.prepare(`
    SELECT ${commentFields} FROM post_comments AS c JOIN profiles AS p ON p.id = c.profile_id
    WHERE c.post_id = ? AND c.profile_id = ? AND c.request_id = ?
  `).get(postId, profileId, requestId) as unknown as PostComment
}
