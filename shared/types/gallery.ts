export interface IdolProfile {
  id: string
  username: string
  displayName: string
  groupName: string | null
  role: string | null
  bio: string | null
  avatarUrl: string | null
  isOfficial: boolean
}

export interface PhotoPost {
  id: string
  profileId: string
  imageUrl: string
  thumbnailUrl: string
  altText: string
  caption: string | null
  publishedAt: string
}

export interface ProfileGallery {
  profile: IdolProfile
  posts: PhotoPost[]
  totalPosts: number
}

export interface FollowState {
  following: boolean
  followerCount: number
  followingCount: number
}

export interface PostDetail {
  post: PhotoPost
  profile: IdolProfile
}

export type ProfileSummary = Pick<IdolProfile, 'username' | 'displayName' | 'groupName' | 'avatarUrl' | 'isOfficial'>

export interface DiscoveryProfile extends ProfileSummary {
  following: boolean
  followerCount: number
  bio: string | null
}

export interface DiscoveryPhoto extends Pick<PhotoPost, 'id' | 'thumbnailUrl' | 'altText'> {
  username: string
}

export interface Discovery {
  profiles: DiscoveryProfile[]
  featuredPhotos: DiscoveryPhoto[]
  posts: DiscoveryPhoto[]
  nextCursor: string | null
}

export interface FeedPost extends PhotoPost, PostLikeState {
  author: ProfileSummary
  commentCount: number
}

export interface HomeFeed {
  posts: FeedPost[]
  nextCursor: string | null
  activeProfiles: ProfileSummary[]
  suggestions: ProfileSummary[]
}

export interface PostComment {
  id: number
  profileId: string
  username: string
  avatarUrl: string | null
  body: string
  createdAt: string
}

export interface PostLikeState {
  liked: boolean
  likeCount: number
}

export interface PostInteractions extends PostLikeState {
  comments: PostComment[]
  nextBefore: number | null
  canDeletePost: boolean
  canModerate: boolean
}

export const commentMaxLength = 500
