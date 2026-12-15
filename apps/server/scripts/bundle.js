/**
 * Compile le serveur en fichiers autonomes pour alwaysdata (offre 100 Mo) :
 *   dist/alwaysdata/server.mjs   API + Socket.io
 *   dist/alwaysdata/seed.mjs     données de démo
 *   dist/alwaysdata/drizzle/     migrations SQL
 *   dist/alwaysdata/package.json seule dépendance native : argon2
 * Sur le serveur, `npm install --omit=dev` n'installe alors que argon2 (~2 Mo).
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'

const root = new URL('..', import.meta.url)
const out = new URL('dist/alwaysdata/', root)
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))

await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })

await build({
  entryPoints: {
    server: new URL('src/index.js', root).pathname,
    seed: new URL('src/db/seed.js', root).pathname
  },
  outdir: out.pathname,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  minify: false,
  sourcemap: false,
  legalComments: 'none',
  // Modules natifs ou facultatifs : jamais embarqués.
  external: ['argon2', 'pg-native', 'bufferutil', 'utf-8-validate', 'pino-pretty'],
  // Certaines dépendances CommonJS appellent require() : on le fournit au format ESM.
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);"
  },
  logLevel: 'warning'
})

await cp(new URL('drizzle/', root), new URL('drizzle/', out), { recursive: true })

await writeFile(
  new URL('package.json', out),
  JSON.stringify(
    {
      name: 'quiz-api',
      private: true,
      type: 'module',
      description: 'Serveur du quiz compilé pour alwaysdata (généré, ne pas modifier)',
      engines: { node: '>=22.12' },
      scripts: { start: 'node server.mjs', seed: 'node seed.mjs' },
      dependencies: { argon2: pkg.dependencies.argon2 }
    },
    null,
    2
  ) + '\n'
)

await writeFile(
  new URL('README.md', out),
  `# quiz-api (version compilée)

Généré automatiquement depuis \`apps/server\` par \`npm run bundle -w @quiz/server\`.
Ne pas modifier ces fichiers à la main.

    npm install --omit=dev --no-audit --no-fund   # installe argon2 uniquement
    node server.mjs                               # démarre l'API

Variables d'environnement : voir apps/server/.env.example dans le dépôt.
`
)

console.log(`Bundle prêt dans ${out.pathname}`)
