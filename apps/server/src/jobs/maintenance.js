import { sql } from 'drizzle-orm'
import { config } from '../config.js'
import { db } from '../db/client.js'
import { logger } from '../lib/logger.js'

/**
 * Tâches planifiées :
 * - annule les sessions inactives depuis plus de 2 h ;
 * - anonymise les pseudos des sessions de plus de 12 mois (RGPD) ;
 * - purge les refresh tokens expirés.
 */
export async function runMaintenance(registry) {
  const stale = await db.execute(sql`
    update sessions set status = 'CANCELLED', ended_at = now()
    where status in ('LOBBY', 'QUESTION', 'REVEAL', 'LEADERBOARD')
      and last_activity_at < now() - ${Math.round(config.staleSessionMs / 1000)}::int * interval '1 second'
    returning id`)
  for (const { id } of stale.rows) {
    const game = registry?.get(id)
    if (game) {
      clearTimeout(game.timer)
      game.out.room('session:cancelled', {})
      registry.remove(id)
    }
  }

  const anonymized = await db.execute(sql`
    update players p set nickname = 'Joueur-' || left(p.id::text, 8)
    from sessions s
    where s.id = p.session_id
      and s.ended_at < now() - ${config.retentionDays}::int * interval '1 day'
      and p.nickname not like 'Joueur-%'`)

  await db.execute(sql`delete from refresh_tokens where expires_at < now() or revoked_at < now() - interval '1 day'`)

  if (stale.rowCount || anonymized.rowCount) {
    logger.info({ cancelled: stale.rowCount, anonymized: anonymized.rowCount }, 'Maintenance')
  }
}

export function scheduleMaintenance(registry, everyMs = 10 * 60 * 1000) {
  const run = () => runMaintenance(registry).catch(err => logger.error({ err }, 'Maintenance en échec'))
  run()
  const timer = setInterval(run, everyMs)
  timer.unref()
  return () => clearInterval(timer)
}
