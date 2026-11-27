import type { DatabaseSync } from 'node:sqlite'
import type { H3Event } from 'h3'
import { generateRequestDetails } from 'web-push'
import type { AccountProfile } from '#shared/types/account'
import { accountSessionHash } from './accounts'
import { inputError } from './request-input'
import { useDatabase } from './sqlite'

const pushHosts = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'])

export function pushVapid(event: H3Event) {
  const { publicKey, privateKey, subject } = useRuntimeConfig(event).push
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null
}

export async function requirePushSession(event: H3Event) {
  const hash = accountSessionHash(event)
  if (!hash) throw inputError(401, 'Inicia sesión para continuar.')

  const db = await useDatabase(event)
  if (!db.prepare('SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?').get(hash, Date.now())) {
    throw inputError(401, 'Inicia sesión para continuar.')
  }
  return { db, hash }
}

function subscriptionKey(value: unknown, length: number) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(value)) return null
  const bytes = Buffer.from(value, 'base64url')
  return bytes.length === length && bytes.toString('base64url') === value ? bytes : null
}

export function readPushSubscription(body: Record<string, unknown>) {
  const { endpoint, keys } = body
  const url = typeof endpoint === 'string' && endpoint.length <= 4096 ? URL.parse(endpoint) : null
  // Solo se permiten conexiones HTTPS a los servicios de push de los navegadores.
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password || url.hash
    || !(pushHosts.has(url.hostname) || url.hostname.endsWith('.notify.windows.com'))) {
    throw inputError(400, 'El servicio de notificaciones de este navegador no es compatible.')
  }

  const { p256dh, auth } = (keys ?? {}) as { p256dh?: unknown, auth?: unknown }
  if (subscriptionKey(p256dh, 65)?.[0] !== 4 || !subscriptionKey(auth, 16)) {
    throw inputError(400, 'La suscripción de notificaciones no es válida.')
  }
  return { endpoint: url.href, p256dh: p256dh as string, auth: auth as string }
}

export async function notifyFollowersOfPhoto(event: H3Event, db: DatabaseSync, author: AccountProfile, id: string) {
  const vapidDetails = pushVapid(event)
  if (!vapidDetails) return

  const subscriptions = db.prepare(`
    SELECT p.session_hash AS sessionHash, p.endpoint, p.p256dh, p.auth
    FROM profile_follows AS f
    JOIN sessions AS s ON s.profile_id = f.follower_id
    JOIN push_subscriptions AS p ON p.session_hash = s.token_hash
    WHERE f.followed_id = ? AND s.expires_at > ?
  `).all(author.id, Date.now()) as { sessionHash: string, endpoint: string, p256dh: string, auth: string }[]
  if (!subscriptions.length) return

  const payload = JSON.stringify({ id, body: `${author.displayName} publicó una foto nueva.` })
  const removeExpired = db.prepare(`
    DELETE FROM push_subscriptions WHERE session_hash = ? AND endpoint = ? AND p256dh = ? AND auth = ?
  `)
  let failures = 0

  for (let offset = 0; offset < subscriptions.length; offset += 10) {
    await Promise.all(subscriptions.slice(offset, offset + 10).map(async ({ endpoint, p256dh, auth, sessionHash }) => {
      try {
        const request = generateRequestDetails({ endpoint, keys: { p256dh, auth } }, payload, {
          vapidDetails, TTL: 24 * 60 * 60,
        })
        const response = await fetch(request.endpoint, {
          method: request.method,
          headers: request.headers,
          body: new Uint8Array(request.body),
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        })
        await response.body?.cancel()
        if (response.status === 404 || response.status === 410) removeExpired.run(sessionHash, endpoint, p256dh, auth)
        else if (!response.ok) failures++
      } catch {
        failures++
      }
    }))
  }

  if (failures) console.warn('Fallaron envíos de notificaciones para la publicación.', id, failures)
}
