import { requireAccount } from '../../../utils/accounts'
import { isModerator } from '../../../utils/post-interactions'
import { inputError, readAccountInput } from '../../../utils/request-input'
import { useDatabase } from '../../../utils/sqlite'

export default defineEventHandler(async (event) => {
  const account = await requireAccount(event)
  const { official } = await readAccountInput(event)
  if (!isModerator(event, account.id)) throw inputError(403, 'No tienes permiso para modificar este perfil.')
  if (typeof official !== 'boolean') throw inputError(400, 'El estado del perfil no es válido.')

  const username = getRouterParam(event, 'username')?.toLowerCase()
  if (!username || !/^[a-z0-9_]{3,30}$/.test(username)) throw inputError(404, 'Perfil no encontrado.')
  const db = await useDatabase(event)
  const result = db.prepare('UPDATE profiles SET is_official = ? WHERE username = ?').run(Number(official), username)
  if (!result.changes) throw inputError(404, 'Perfil no encontrado.')
  return { isOfficial: official }
})
