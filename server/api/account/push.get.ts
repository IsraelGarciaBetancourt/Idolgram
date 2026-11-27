import { pushVapid, requirePushSession } from '../../utils/push-notifications'

export default defineEventHandler(async (event) => {
  const { db, hash } = await requirePushSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const subscription = db.prepare('SELECT endpoint FROM push_subscriptions WHERE session_hash = ?').get(hash) as { endpoint: string } | undefined
  return { publicKey: pushVapid(event)?.publicKey ?? null, endpoint: subscription?.endpoint ?? null }
})
