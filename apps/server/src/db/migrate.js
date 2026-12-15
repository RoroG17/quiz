import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { closeDb, db } from './client.js'

/** Applique les migrations SQL de /drizzle (utilisé au déploiement). */
export async function runMigrations() {
  const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url))
  await migrate(db, { migrationsFolder })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations()
    .then(() => {
      console.log('Migrations appliquées.')
      return closeDb()
    })
    .catch(err => {
      console.error(err)
      process.exit(1)
    })
}
