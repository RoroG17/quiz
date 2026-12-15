import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { config } from '../config.js'
import * as schema from './schema.js'

const ssl =
  /sslmode=require/.test(config.databaseUrl) ? { rejectUnauthorized: false } : undefined

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  ssl
})

export const db = drizzle(pool, { schema })

export async function closeDb() {
  await pool.end()
}
