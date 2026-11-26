import { limitAccountAttempts, loginAccount } from '../../utils/accounts'
import { readAccountInput } from '../../utils/request-input'

export default defineEventHandler(async (event) => {
  const body = await readAccountInput(event)
  limitAccountAttempts(event)
  return loginAccount(event, body)
})
