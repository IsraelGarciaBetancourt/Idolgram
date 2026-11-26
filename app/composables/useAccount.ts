import type { AccountProfile } from '#shared/types/account'

export function useAccount() {
  return useFetch<{ account: AccountProfile | null, canModerate: boolean }>('/api/auth/session', {
    key: 'idolgram:session',
    default: () => ({ account: null, canModerate: false }),
  })
}
