import { pushVapid, readPushSubscription, requirePushSession } from '../../utils/push-notifications'
import { inputError, readAccountInput } from '../../utils/request-input'

export default defineEventHandler(async (event) => {
  const body = await readAccountInput(event)
  const { db, hash } = await requirePushSession(event)
  if (!pushVapid(event)) throw inputError(503, 'Las notificaciones aún no están disponibles.')
  const { endpoint, p256dh, auth } = readPushSubscription(body)

  db.exec('BEGIN IMMEDIATE')
  try {
    const existing = db.prepare('SELECT session_hash, p256dh, auth FROM push_subscriptions WHERE endpoint = ?').get(endpoint)
    if (existing && existing.session_hash !== hash && (existing.p256dh !== p256dh || existing.auth !== auth)) {
      throw inputError(409, 'No se pudo asociar la suscripción con esta sesión.')
    }
    db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? OR session_hash = ?').run(endpoint, hash)
    db.prepare('INSERT INTO push_subscriptions (session_hash, endpoint, p256dh, auth) VALUES (?, ?, ?, ?)')
      .run(hash, endpoint, p256dh, auth)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  return { ok: true }
})
