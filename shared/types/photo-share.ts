import type { PostPhoto, ProfileSummary } from './gallery'

export type ShareRecipient = Pick<ProfileSummary, 'username' | 'displayName' | 'avatarUrl'>

export interface ReceivedPhoto {
  id: number
  senderUsername: string
  senderAvatarUrl: string | null
  createdAt: string
  postId: string
  photo: PostPhoto | null
}

export interface ReceivedPhotosPage {
  shares: ReceivedPhoto[]
  nextBefore: number | null
}

export const postPhotoUrlPattern = /^\/media\/[a-z0-9_-]{1,100}\.webp$/
