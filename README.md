# quiz.

Quiz multijoueur en direct, façon soirée quiz : le présentateur importe ses questions en JSON, projette la partie, et les joueurs répondent depuis leur téléphone après avoir scanné un QR code. Classement, points selon la rapidité, questions à réponses multiples et statistiques détaillées.

## Stack

| Couche | Choix |
| --- | --- |
| Front | Quasar 2 (Vue 3) + Pinia, socket.io-client |
| Back | Node 22, Express 5, Socket.io 4 |
| Base | PostgreSQL 16 via Drizzle ORM (migrations SQL versionnées) |
| Partagé | `@quiz/shared` : schémas Zod, règles de score, noms d'événements |
| Outillage | npm workspaces |
| Tests | Vitest, Supertest, socket.io-client |
| Hébergement | Netlify (front) + alwaysdata (API, temps réel, PostgreSQL) |

## Structure

```
apps/
  web/        front Quasar (écrans gestion, écran projeté, téléphone)
  server/     API REST /api/v1 + passerelle Socket.io + moteur de jeu
    drizzle/  migrations SQL
packages/
  shared/     code commun front/back
```

## Démarrer en local

Prérequis : Node 22 et npm 10, Docker (ou un PostgreSQL 16 local).

```bash
npm install
docker compose up -d                 # PostgreSQL sur :5432 (bases quiz et quiz_test)
cp apps/server/.env.example apps/server/.env
npm run db:migrate                   # crée les tables
npm run db:seed                      # compte de démo + 2 quiz
npm run dev                          # API :3000 + front :9000
```

Ouvrir http://localhost:9000 et se connecter avec **demo@quiz.local / demo-quiz-2026**.
Pour jouer depuis un téléphone du même réseau, utiliser l'adresse IP affichée par `quasar dev` et mettre cette URL dans `PUBLIC_APP_URL` et `CORS_ORIGIN`.

## Scripts

| Commande | Effet |
| --- | --- |
| `npm run dev` | API + front en mode développement |
| `npm test` | tests du paquet partagé et du serveur (PostgreSQL requis) |
| `npm run build` | build du front dans `apps/web/dist/spa` |
| `npm run db:migrate` | applique les migrations |
| `npm run bundle -w @quiz/server` | compile le serveur pour alwaysdata |
| `npm run db:generate` | génère une migration après modification de `src/db/schema.js` |
| `npm run lint` / `npm run lint:check` | formatage + lint (oxfmt, oxlint) |

## Format d'import

```json
{
  "version": 1,
  "title": "Culture générale",
  "defaultTimeLimit": 20,
  "questions": [
    { "text": "Capitale de l'Australie ?", "timeLimit": 15, "choices": ["Sydney", "Canberra", "Melbourne", "Perth"], "correct": [1] },
    { "text": "Lesquels sont des mammifères ?", "choices": ["Dauphin", "Requin", "Chauve-souris", "Manchot"], "correct": [0, 2] }
  ]
}
```

2 à 4 choix par question, au moins une bonne réponse. Avec plusieurs indices dans `correct`, la question devient « à réponses multiples » : le joueur coche plusieurs choix et n'a les points que s'il trouve exactement la bonne combinaison. Un modèle est téléchargeable depuis l'écran d'import.

## Règles de jeu

- Le serveur décide de tout : minuteur, bonnes réponses (jamais envoyées avant la révélation), points.
- Points : `round(P × (1 − t / 2T))` pour une réponse juste, 0 sinon (P = points de la question, t = temps de réponse, T = temps limite).
- Classement : score, puis temps cumulé des bonnes réponses, puis ordre d'arrivée.
- Un joueur qui recharge sa page retrouve sa place (jeton de reconnexion en `sessionStorage`, 5 s de délai de grâce).

## Déploiement

### Back + base sur alwaysdata

Le serveur est publié **compilé** sur la branche `alwaysdata` du dépôt (≈ 5 Mo, construite par `.github/workflows/deploy.yml` après chaque CI verte). Le compte alwaysdata n'installe donc ni le monorepo ni ses dépendances : l'offre gratuite de 100 Mo suffit.

1. Créer une base **PostgreSQL** et son utilisateur depuis l'administration alwaysdata.
2. En SSH :
   ```bash
   git clone --depth 1 --branch alwaysdata https://github.com/RoroG17/quiz.git ~/quiz-api
   cd ~/quiz-api && npm install --omit=dev --no-audit --no-fund && npm cache clean --force
   ```
3. Créer un site de type **Node.js** : commande `node server.mjs`, répertoire de travail `/home/COMPTE/quiz-api`.
4. Variables d'environnement du site :
   `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET` (longue chaîne aléatoire), `PUBLIC_APP_URL` (URL Netlify), `CORS_ORIGIN` (URL Netlify), `MIGRATE_ON_START=true`.
   L'adresse est déjà prise par un autre site (PHP…) ? Donner au site l'adresse `COMPTE.alwaysdata.net/quiz` et ajouter `BASE_PATH=/quiz` : le serveur répond alors sous `/quiz` (`/quiz/health`, `/quiz/api/v1`, `/quiz/socket.io`).
5. Vérifier `https://COMPTE.alwaysdata.net/health`.

Pour compiler à la main : `npm run bundle -w @quiz/server` (résultat dans `apps/server/dist/alwaysdata`).
Le job `deploy` du même workflow peut ensuite mettre à jour et redémarrer le site automatiquement (secrets listés en tête du fichier, variable `DEPLOY_ENABLED=true`).

### Front sur Netlify

1. Relier le dépôt à Netlify : la configuration est lue dans `netlify.toml`.
2. Remplacer `VOTRE-COMPTE` dans `netlify.toml` par le site alwaysdata (proxy `/api/*`).
3. Définir la variable `VITE_SOCKET_URL` = URL alwaysdata (connexion temps réel directe).

## Documents du projet

- Spécification technique, plan de développement et maquettes : dans le projet Claude « Quiz ».
- Écarts assumés avec la spec initiale : front en **Vue / Quasar** (au lieu de React), **Drizzle** à la place de Prisma (aucun binaire à télécharger, déploiement plus simple sur alwaysdata), code en JavaScript (ESM).
