import { currentAccount } from '../../../utils/accounts'
import { followState, followTarget } from '../../../utils/follows'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const account = await currentAccount(event)
  const { db, id } = await followTarget(event)
  return followState(db, id, account?.id ?? null)
})
