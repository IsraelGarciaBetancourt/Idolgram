import type { IdolProfile } from './gallery'

export type AccountProfile = Pick<IdolProfile, 'id' | 'username' | 'displayName' | 'groupName' | 'role' | 'bio' | 'avatarUrl'>

export const photoMaxBytes = 10 * 1024 * 1024
export const photoTypes = ['image/jpeg', 'image/png', 'image/webp']
