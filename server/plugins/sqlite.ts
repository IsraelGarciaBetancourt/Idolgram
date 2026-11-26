import { closeDatabase } from '../utils/sqlite'

export default defineNitroPlugin((app) => {
  app.hooks.hook('close', closeDatabase)
})
