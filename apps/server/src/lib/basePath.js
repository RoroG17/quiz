/**
 * Retire le préfixe BASE_PATH des URL reçues, avant Express et Socket.io.
 * Fonctionne que l'hébergeur transmette le préfixe (/quiz/api/v1/…) ou non
 * (/api/v1/…) : le serveur répond dans les deux cas.
 * À appeler APRÈS createGateway : Socket.io réordonne les écouteurs « request ».
 */
export function stripBasePath(server, basePath) {
  if (!basePath) return
  const strip = req => {
    if (req.url === basePath) req.url = '/'
    else if (req.url.startsWith(`${basePath}/`) || req.url.startsWith(`${basePath}?`)) {
      req.url = req.url.slice(basePath.length) || '/'
    }
  }
  server.prependListener('request', strip)
  server.prependListener('upgrade', strip)
}
