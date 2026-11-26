import { requireAccount } from '../../utils/accounts'
import { readAccountInput, readText } from '../../utils/request-input'
import { useDatabase } from '../../utils/sqlite'

export default defineEventHandler(async (event) => {
  const body = await readAccountInput(event)
  const account = await requireAccount(event)
  const displayName = readText(body.displayName, 'Nombre', 80, true)
  const groupName = readText(body.groupName, 'Grupo', 80)
  const role = readText(body.role, 'Rol', 80)
  const bio = readText(body.bio, 'Biografía', 300)
  const db = await useDatabase(event)
  db.prepare('UPDATE profiles SET display_name = ?, group_name = ?, role = ?, bio = ? WHERE id = ?')
    .run(displayName, groupName, role, bio, account.id)
  return { username: account.username }
})
