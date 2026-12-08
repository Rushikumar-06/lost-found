# Deploy — Lost & Found Detective

The app is stateless: all data lives in MongoDB, no filesystem writes happen
at runtime, config is env-only. Deploy the same build anywhere Node 20+ runs.

## 1. Database

Provision MongoDB (Atlas recommended for deploys, `docker compose up -d`
for local). No migrations: the app creates collections + indexes on first
connect (`lib/mongo.ts`):

- `lost.id`, `found.id`, `claims.id` — unique
- `claims (claimant, status)`, `notifications (to, createdAt desc)` — query indexes

## 2. Environment

| Var | Required | Example |
|---|---|---|
| `MONGODB_URI` | yes (only required) | `mongodb+srv://user:pass@cluster/lost_found?retryWrites=true&w=majority` |
| `APP_ORIGIN` | no | `https://lost-and-find.example.edu` — canonical origin for absolute OG/canonical URLs; unset = relative URLs, deploys fine |
| `GOOGLE_VISION_API_KEY` | no | unset = local matcher only |

Copy `.env.example` → provider env vars (`MONGODB_URI` is the only secret).
The database name travels in the URI path (`.../lost_found?...`); when the
path is empty the app uses `lost_found`. Never commit real URIs (they would
carry credentials — the repo contains none).

## 3. Build & run (any host: VPS, Render, Railway, Fly, Vercel*)

```bash
npm ci
npm run seed   # once per database: 6 lost + 6 found (idempotent)
npm run build
npm start      # serves on $PORT (default 3000)
```

Docker (standalone output):

```bash
docker build -t lost-found .
docker run -p 3000:3000 -e MONGODB_URI='...' -e APP_ORIGIN='https://...' lost-found
```

\* Serverless (Vercel/Netlify): the lazy Mongo client is created per
invocation and reused while the instance is warm; `serverSelectionTimeoutMS`
is 5s so cold starts fail fast instead of hanging. No file writes occur, so
read-only filesystems are fine.

## 4. Verify the deploy

```bash
curl https://<host>/api/health
# {"ok":true,"time":"...","counts":{"lost":6,"found":6,"claims":0}}
```

Then run the e2e suite against it from this repo (needs a local build only
for booting; point at the deploy by adapting `BASE` — or trust the
pre-deploy `npm test` run, which boots the same production build).

## 5. Operate

- Logs: stdout via `next start` (ship to the host's log drain).
- Backup: Atlas continuous backup / `mongodump` on schedule.
- Rollback: redeploy the previous commit — no schema migrations exist, so any
  build works against the same collections (additive fields only, e.g.
  `quizSeed` backfills via claim-id fallback).
