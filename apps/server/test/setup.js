import { sql } from 'drizzle-orm'
import { afterAll, beforeAll } from 'vitest'
import { db } from '../src/db/client.js'
import { runMigrations } from '../src/db/migrate.js'

beforeAll(async () => {
  await runMigrations()
  await db.execute(sql`truncate users, quizzes, sessions, players, answers, refresh_tokens cascade`)
})

afterAll(async () => {
  // Le pool est partagé par tous les tests d'un même fichier : fermé par le processus.
})
