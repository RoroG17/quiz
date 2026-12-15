import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { closeDb, db } from './client.js'

/**
 * Dossier des migrations SQL : à côté du fichier en version compilée
 * (dist/alwaysdata/drizzle), sinon apps/server/drizzle.
 */
function migrationsFolder() {
  if (process.env.MIGRATIONS_DIR) return process.env.MIGRATIONS_DIR
  const bundled = fileURLToPath(new URL('./drizzle', import.meta.url))
  return existsSync(bundled) ? bundled : fileURLToPath(new URL('../../drizzle', import.meta.url))
}

/** Applique les migrations SQL (utilisé au déploiement). */
export async function runMigrations() {
  await migrate(db, { migrationsFolder: migrationsFolder() })
}

if (process.argv[1]?.endsWith('migrate.js')) {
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
