import { currentAccount } from '../../utils/accounts'
import { isModerator } from '../../utils/post-interactions'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return currentAccount(event).then(account => ({ account, canModerate: isModerator(event, account?.id) }))
})
