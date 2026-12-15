import { createServer } from 'node:http'
import { createApp } from './app.js'
import { config } from './config.js'
import { closeDb } from './db/client.js'
import { runMigrations } from './db/migrate.js'
import { scheduleMaintenance } from './jobs/maintenance.js'
import { stripBasePath } from './lib/basePath.js'
import { logger } from './lib/logger.js'
import { createGateway } from './realtime/gateway.js'

if (process.env.MIGRATE_ON_START === 'true') {
  await runMigrations()
  logger.info('Migrations appliquées')
}

const app = createApp()
const server = createServer(app)
const { io, registry } = createGateway(server)
// Après Socket.io, qui réordonne les écouteurs « request » : le préfixe est retiré en premier.
stripBasePath(server, config.basePath)
const stopMaintenance = scheduleMaintenance(registry)

server.listen(config.port, config.host, () => {
  logger.info(`API prête sur http://localhost:${config.port}`)
})

async function shutdown(signal) {
  logger.info({ signal }, 'Arrêt en cours')
  stopMaintenance()
  io.close()
  server.close()
  await closeDb()
  process.exit(0)
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
