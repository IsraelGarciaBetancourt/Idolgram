import type { PostComment } from './gallery'

export type LivePostUpdate =
  | { type: 'like', postId: string, likeCount: number }
  | { type: 'comment', postId: string, comment: PostComment, commentCount: number }
  | { type: 'comment-deleted', postId: string, commentId: number, commentCount: number }
