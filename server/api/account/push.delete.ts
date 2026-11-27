import { requirePushSession } from '../../utils/push-notifications'
import { requireAppRequest } from '../../utils/request-input'

export default defineEventHandler(async (event) => {
  requireAppRequest(event)
  const { db, hash } = await requirePushSession(event)
  db.prepare('DELETE FROM push_subscriptions WHERE session_hash = ?').run(hash)
  return { ok: true }
})
