import { limitAccountAttempts, registerAccount } from '../../utils/accounts'
import { readAccountInput } from '../../utils/request-input'

export default defineEventHandler(async (event) => {
  const body = await readAccountInput(event)
  limitAccountAttempts(event)
  const account = await registerAccount(event, body)
  setResponseStatus(event, 201)
  return account
})
