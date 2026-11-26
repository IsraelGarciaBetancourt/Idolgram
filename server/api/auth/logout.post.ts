import { endAccountSession } from '../../utils/accounts'
import { requireAppRequest } from '../../utils/request-input'

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  await endAccountSession(event)
  return { ok: true }
})
