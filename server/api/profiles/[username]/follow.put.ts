import { requireAccount } from '../../../utils/accounts'
import { followState, followTarget } from '../../../utils/follows'
import { inputError, readAccountInput } from '../../../utils/request-input'

export default defineEventHandler(async (event) => {
  const account = await requireAccount(event)
  const { following } = await readAccountInput(event)
  if (typeof following !== 'boolean') throw inputError(400, 'El estado de seguimiento no es válido.')
  const { db, id } = await followTarget(event)
  if (account.id === id) throw inputError(400, 'No puedes seguir tu propia cuenta.')
  if (following) {
    db.prepare('INSERT INTO profile_follows VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(account.id, id, new Date().toISOString())
  } else {
    db.prepare('DELETE FROM profile_follows WHERE follower_id = ? AND followed_id = ?').run(account.id, id)
  }
  return followState(db, id, account.id)
})
