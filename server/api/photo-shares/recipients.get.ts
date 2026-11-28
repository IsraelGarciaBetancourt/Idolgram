import type { ShareRecipient } from '#shared/types/photo-share'
import { requireAccount } from '../../utils/accounts'
import { readText } from '../../utils/request-input'
import { normalizeProfileSearch, useDatabase } from '../../utils/sqlite'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const account = await requireAccount(event)
  const input = readText(getQuery(event).q, 'Búsqueda', 80)
  const query = normalizeProfileSearch(input?.replace(/^@/, '').trim())
  const db = await useDatabase(event)
  const recipients = db.prepare(`
    SELECT p.username, p.display_name AS displayName, '/media/' || p.avatar_key AS avatarUrl
    FROM accounts AS a
    JOIN profiles AS p ON p.id = a.profile_id
    LEFT JOIN profile_follows AS f ON f.follower_id = ? AND f.followed_id = a.profile_id
    WHERE a.profile_id <> ?
      AND (? = '' OR instr(p.username, ?) > 0 OR instr(profile_search_key(p.display_name), ?) > 0)
    ORDER BY p.username = ? DESC, instr(p.username, ?) = 1 DESC,
      f.followed_id IS NOT NULL DESC, p.display_name COLLATE NOCASE, p.username
    LIMIT 20
  `).all(account.id, account.id, query, query, query, query, query) as unknown as ShareRecipient[]
  return { recipients }
})
