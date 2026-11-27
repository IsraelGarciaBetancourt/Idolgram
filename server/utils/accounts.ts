import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import type { AccountProfile } from '#shared/types/account'
import { inputError, readText } from './request-input'
import { useDatabase } from './sqlite'

const sessionCookie = 'idolgram_session'
const sessionLifetime = 30 * 24 * 60 * 60
const profileColumns = "p.id, p.username, p.display_name AS displayName, p.group_name AS groupName, p.role, p.bio, '/media/' || p.avatar_key AS avatarUrl"
const dummySalt = randomBytes(16).toString('hex')
const attempts = new Map<string, number>()
let attemptsResetAt = 0

export function limitAccountAttempts(event: H3Event) {
  const now = Date.now()
  if (now >= attemptsResetAt) {
    attempts.clear()
    attemptsResetAt = now + 5 * 60 * 1000
  }
  const address = event.node.req.socket.remoteAddress ?? 'local'
  const used = attempts.get(address) ?? 0
  if (used >= 30 || (!used && attempts.size >= 10_000)) {
    throw inputError(429, 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.')
  }
  attempts.set(address, used + 1)
}

export function credentialsFrom(body: Record<string, unknown>) {
  const email = readText(body.email, 'Correo', 254, true).toLowerCase()
  const password = body.password
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw inputError(400, 'Escribe un correo válido.')
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw inputError(400, 'La contraseña debe tener entre 8 y 128 caracteres.')
  }
  return { email, password }
}

function passwordKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

function sessionHash(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function sessionToken(event: H3Event) {
  const token = getCookie(event, sessionCookie)
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null
}

export function accountSessionHash(event: H3Event) {
  const token = sessionToken(event)
  return token ? sessionHash(token) : null
}

export async function currentAccount(event: H3Event): Promise<AccountProfile | null> {
  const hash = accountSessionHash(event)
  if (!hash) return null

  const db = await useDatabase(event)
  const account = db.prepare(`
    SELECT ${profileColumns}
    FROM sessions AS s JOIN profiles AS p ON p.id = s.profile_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).get(hash, Date.now()) as unknown as AccountProfile | undefined

  return account ?? null
}

export async function requireAccount(event: H3Event) {
  const account = await currentAccount(event)
  if (!account) throw inputError(401, 'Inicia sesión para continuar.')
  return account
}

export async function startAccountSession(event: H3Event, profileId: string) {
  const db = await useDatabase(event)
  const token = randomBytes(32).toString('hex')
  const now = Date.now()
  const previous = sessionToken(event)
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now)
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sessionHash(token), profileId, now + sessionLifetime * 1000)
  if (previous) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionHash(previous))

  setCookie(event, sessionCookie, token, {
    httpOnly: true, sameSite: 'lax', secure: getRequestProtocol(event) === 'https', path: '/', maxAge: sessionLifetime,
  })
}

export async function endAccountSession(event: H3Event) {
  const token = sessionToken(event)
  if (token) {
    const db = await useDatabase(event)
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sessionHash(token))
  }
  deleteCookie(event, sessionCookie, { path: '/' })
}

export async function registerAccount(event: H3Event, body: Record<string, unknown>) {
  const { email, password } = credentialsFrom(body)
  const username = readText(body.username, 'Usuario', 30, true).toLowerCase()
  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    throw inputError(400, 'El usuario debe tener de 3 a 30 letras, números o guiones bajos.')
  }
  const displayName = readText(body.displayName, 'Nombre', 80, true)
  const salt = randomBytes(16).toString('hex')
  const hash = await passwordKey(password, salt)
  const profileId = randomUUID()
  const db = await useDatabase(event)
  db.exec('BEGIN IMMEDIATE')
  try {
    if (db.prepare('SELECT 1 FROM profiles WHERE username = ?').get(username)) {
      throw inputError(409, 'Ese nombre de usuario ya está en uso.')
    }
    if (db.prepare('SELECT 1 FROM accounts WHERE email = ?').get(email)) {
      throw inputError(409, 'Ya existe una cuenta con ese correo.')
    }
    db.prepare('INSERT INTO profiles (id, username, display_name) VALUES (?, ?, ?)').run(profileId, username, displayName)
    db.prepare('INSERT INTO accounts VALUES (?, ?, ?)').run(profileId, email, `${salt}:${hash.toString('hex')}`)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  await startAccountSession(event, profileId)
  return { username }
}

export async function loginAccount(event: H3Event, body: Record<string, unknown>) {
  const { email, password } = credentialsFrom(body)
  const db = await useDatabase(event)
  const row = db.prepare(`
    SELECT a.profile_id AS profileId, a.password_hash AS passwordHash, p.username
    FROM accounts AS a JOIN profiles AS p ON p.id = a.profile_id WHERE a.email = ?
  `).get(email) as { profileId: string, passwordHash: string, username: string } | undefined
  const [salt, expected] = row?.passwordHash.split(':') ?? [dummySalt, '00'.repeat(64)]
  const actual = await passwordKey(password, salt!)
  const matches = timingSafeEqual(actual, Buffer.from(expected!, 'hex'))
  if (!row || !matches) throw inputError(401, 'El correo o la contraseña no coinciden.')
  await startAccountSession(event, row.profileId)
  return { username: row.username }
}
