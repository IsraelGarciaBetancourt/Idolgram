import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { H3Event } from 'h3'
import { demoPosts, demoProfile } from './demo-gallery'

const schemaVersion = 8
const schema = `
  CREATE TABLE profiles (
    id TEXT PRIMARY KEY NOT NULL,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE
      CHECK (length(username) BETWEEN 3 AND 30 AND username NOT GLOB '*[^a-z0-9_]*'),
    display_name TEXT NOT NULL CHECK (length(trim(display_name)) > 0),
    group_name TEXT,
    role TEXT,
    bio TEXT,
    avatar_key TEXT
  ) STRICT;

  CREATE TABLE posts (
    id TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    image_key TEXT NOT NULL,
    thumbnail_key TEXT NOT NULL,
    alt_text TEXT NOT NULL,
    caption TEXT,
    published_at TEXT
  ) STRICT;

  CREATE INDEX posts_profile_published_idx
    ON posts (profile_id, published_at DESC, id DESC) WHERE published_at IS NOT NULL;
  CREATE INDEX posts_image_key_idx ON posts (image_key) WHERE published_at IS NOT NULL;
  CREATE INDEX posts_thumbnail_key_idx ON posts (thumbnail_key) WHERE published_at IS NOT NULL;
  CREATE INDEX profiles_avatar_key_idx ON profiles (avatar_key);
`

const accountSchema = `
  CREATE TABLE accounts (
    profile_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL
  ) STRICT;

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY NOT NULL,
    profile_id TEXT NOT NULL REFERENCES accounts(profile_id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT;

  CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

  ALTER TABLE posts ADD COLUMN upload_id TEXT;
  CREATE UNIQUE INDEX posts_upload_idx ON posts (profile_id, upload_id);
`

const interactionSchema = `
  CREATE TABLE post_likes (
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES accounts(profile_id) ON DELETE CASCADE,
    PRIMARY KEY (post_id, profile_id)
  ) STRICT;

  CREATE TABLE post_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES accounts(profile_id) ON DELETE CASCADE,
    request_id TEXT NOT NULL,
    body TEXT NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 500),
    created_at TEXT NOT NULL,
    UNIQUE (post_id, profile_id, request_id)
  ) STRICT;

  CREATE INDEX post_comments_page_idx ON post_comments (post_id, id DESC);
`

let connection: Promise<DatabaseSync> | undefined

export function mediaDirectory(event: H3Event): string {
  const { dataDir } = useRuntimeConfig(event)
  return resolve(dataDir, 'media')
}

function mediaKey(url: string) {
  return url.slice('/media/'.length)
}

async function readDemoMedia() {
  const urls = [demoProfile.avatarUrl, ...demoPosts.flatMap(post => [post.imageUrl, post.thumbnailUrl])]
  const assets = useStorage('assets:server:demo')

  return Promise.all(urls.map(async (url) => {
    if (!url) throw new Error('Falta la imagen de demostración del perfil')

    const key = mediaKey(url)
    const data = await assets.getItemRaw<Buffer>(key.slice('demo-'.length))
    if (!data) throw new Error(`Falta la imagen de demostración ${key}`)
    return { key, data }
  }))
}

function seedGallery(db: DatabaseSync) {
  const { id, username, displayName, groupName, role, bio, avatarUrl } = demoProfile
  db.prepare(`
    INSERT INTO profiles (id, username, display_name, group_name, role, bio, avatar_key)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, username, displayName, groupName, role, bio, avatarUrl ? mediaKey(avatarUrl) : null)

  const insertPost = db.prepare(`
    INSERT INTO posts (id, profile_id, image_key, thumbnail_key, alt_text, caption, published_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  for (const post of demoPosts) {
    insertPost.run(
      post.id, post.profileId, mediaKey(post.imageUrl), mediaKey(post.thumbnailUrl),
      post.altText, post.caption, post.publishedAt,
    )
  }
}

function getSchemaVersion(db: DatabaseSync): number {
  return Number(db.prepare('PRAGMA user_version').get()?.user_version)
}

export function normalizeProfileSearch(value: unknown) {
  return typeof value === 'string'
    ? value.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
    : ''
}

async function openDatabase(event: H3Event) {
  const { dataDir, seedDemo } = useRuntimeConfig(event)
  const mediaDir = mediaDirectory(event)
  mkdirSync(mediaDir, { recursive: true })
  const db = new DatabaseSync(resolve(dataDir, 'idolgram.sqlite'))

  try {
    db.function('profile_search_key', { deterministic: true }, normalizeProfileSearch)
    db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
    const version = getSchemaVersion(db)
    if (version === schemaVersion) return db
    if (version > schemaVersion) throw new Error(`Versión de SQLite incompatible: ${version}`)

    const media = version === 0 && seedDemo ? await readDemoMedia() : []
    db.exec('BEGIN IMMEDIATE')
    try {
      // Otro proceso puede haber inicializado el archivo mientras se leían las imágenes.
      const lockedVersion = getSchemaVersion(db)
      if (lockedVersion > schemaVersion) throw new Error(`Versión de SQLite incompatible: ${lockedVersion}`)
      if (lockedVersion === 0) {
        db.exec(schema)
        if (seedDemo) {
          for (const { key, data } of media) {
            writeFileSync(join(mediaDir, key), data)
          }
          seedGallery(db)
        }
      }
      if (lockedVersion < 2) db.exec(accountSchema)
      if (lockedVersion < 3) db.exec(interactionSchema)
      if (lockedVersion < 4) db.exec('ALTER TABLE profiles ADD COLUMN is_official INTEGER NOT NULL DEFAULT 0 CHECK (is_official IN (0, 1))')
      if (lockedVersion < 5) db.exec(`
        CREATE TABLE profile_follows (
          follower_id TEXT NOT NULL REFERENCES accounts(profile_id) ON DELETE CASCADE,
          followed_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          PRIMARY KEY (follower_id, followed_id),
          CHECK (follower_id <> followed_id)
        ) STRICT;
        CREATE INDEX profile_follows_followed_idx ON profile_follows (followed_id, follower_id);
      `)
      if (lockedVersion < 6) db.exec(`
        CREATE TABLE push_subscriptions (
          session_hash TEXT PRIMARY KEY NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
          endpoint TEXT NOT NULL UNIQUE,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL
        ) STRICT;
        CREATE INDEX sessions_profile_idx ON sessions (profile_id);
      `)
      if (lockedVersion < 7) db.exec(`
        CREATE TABLE post_photos (
          post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          position INTEGER NOT NULL CHECK (position BETWEEN 2 AND 10),
          image_key TEXT NOT NULL UNIQUE,
          thumbnail_key TEXT NOT NULL UNIQUE,
          alt_text TEXT NOT NULL,
          batch_id TEXT NOT NULL,
          PRIMARY KEY (post_id, position)
        ) STRICT;
      `)
      if (lockedVersion < 8) db.exec(`
        CREATE TABLE photo_shares (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
          photo_key TEXT NOT NULL,
          sender_id TEXT NOT NULL REFERENCES accounts(profile_id) ON DELETE CASCADE,
          recipient_id TEXT NOT NULL REFERENCES accounts(profile_id) ON DELETE CASCADE,
          request_id TEXT NOT NULL,
          created_at TEXT NOT NULL,
          UNIQUE (sender_id, request_id),
          CHECK (sender_id <> recipient_id)
        ) STRICT;
        CREATE INDEX photo_shares_inbox_idx ON photo_shares (recipient_id, id DESC);
        CREATE INDEX photo_shares_post_idx ON photo_shares (post_id);
      `)
      db.exec(`PRAGMA user_version = ${schemaVersion}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }

    return db
  } catch (error) {
    db.close()
    throw error
  }
}

export function useDatabase(event: H3Event) {
  connection ??= openDatabase(event).catch((error) => {
    connection = undefined
    throw error
  })
  return connection
}

export async function closeDatabase() {
  const db = await connection?.catch(() => undefined)
  db?.close()
  connection = undefined
}
