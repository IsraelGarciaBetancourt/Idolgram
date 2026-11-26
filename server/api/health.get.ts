import { access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { mediaDirectory, useDatabase } from '../utils/sqlite'

export default defineEventHandler(async (event) => {
  const db = await useDatabase(event)
  db.prepare('SELECT 1').get()
  await access(mediaDirectory(event), constants.W_OK)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { status: 'ok' }
})
