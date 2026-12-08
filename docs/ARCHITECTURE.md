# Architecture — Lost & Found Detective

Next.js 14 App Router + TypeScript (strict) + Tailwind. MongoDB (no auth,
no other external keys) plus deterministic scoring and a 4-agent pipeline
in `lib/`.

## Request flow

```
Browser (React client components, App Router pages)
  │  fetch JSON
  ▼
API routes (app/api/*) — validate (lib/validate.ts) → rate-limit (lib/rate.ts)
  │  → Scout normalize (lib/agents.ts) → store (lib/store.ts, atomic tmp+rename)
  │  → Matcher (src/matching.ts) → Notifier (lib/notify.ts, local append-only log)
  ▼
MongoDB collections `lost` / `found` / `claims` / `notifications` (env: `MONGODB_URI` only; db from URI path or `lost_found`)
```

Pages are thin: `app/items/[id]` loads `{ item, matches }` in **one** request
from `GET /api/items/[id]` (public views only — contact/custody/ownerId stripped
by `publicItem()`). The old 3-fetch fan-out is gone.

## Matching (src/matching.ts — single source of truth; lib/matching.ts re-exports)

`confidence = 0.45·text + 0.25·image + 0.15·time + 0.15·location`

- **text**: cosine similarity of TF vectors over title+description+brand+colors,
  plus category/brand/color bonus capped at 0.2.
- **image**: best-pair `0.6·aHash + 0.4·histogram`; `null` when either side has
  no photos → falls back to the text signal (never gates handovers alone).
  Placeholder/malformed hashes are rejected, real uploads get a stable/random
  16-hex aHash.
- **time**: linear decay, 1 → 0 over 60 days. **location**: haversine, 1 → 0
  from 1 km to 50 km.
- Tiers: `likely ≥ 0.80`, `review ≥ 0.55` (notify), `auto_suggest ≥ 0.35`,
  else `no_match` (dropped from rankings). Quiz eligibility ≥ 0.65.

## Agentic pipeline (lib/agents.ts, lib/quiz.ts, lib/notify.ts, lib/claims.ts)

| Agent | Job |
|---|---|
| Scout | Normalize reports: required title/location/date, category alias, color extract, PII strip (email/phone → `[contact]`), coordinate validation, idempotency guard. |
| Matcher | Rank candidates with explanations (`reasons[]` strings shown in UI). |
| Verifier | 3-question quiz sampled per-claim via server-side `quizSeed` (never sent to clients); 2/3 to pass; strict answer-shape validation; attempts lockout after 2 fails; verified claims cannot retake (409). |
| Notifier | Append-only notification log + claim state machine `pending → verified → approved → handed_over` (`lib/claims.ts`: terminal states immutable, one live claim per triple so lockout can't be reset with a fresh claim). |

## API surface

| Route | Methods | Notes |
|---|---|---|
| /api/health | GET | `{ ok, counts }`, 503 when store unreachable |
| /api/lost, /api/found | GET (q/category/status/where), POST | POST validates + Scout-normalizes; photoUrl must be http(s) |
| /api/match | GET `?itemId=`, POST `{ lostId }` | 400 without id, 404 unknown id (no silent fallback) |
| /api/items/[id] | GET | `{ item, matches }` single response |
| /api/claims | GET (?claimant), POST, PATCH | State-machine-guarded transitions; `quizSeed` stripped from all responses |
| /api/verify | POST | Questions without answers → grading; 409 on non-pending claims |
| /api/notifications, /api/notify | GET/POST | Rate-limited; plain-handle demo model |

## Security model (no authentication — deliberate, see docs/DECISIONS.md)

Fail-closed input validation, PII stripping, http(s)-only photo URLs, per-route
in-memory rate limits, security headers (`nosniff`, `SAMEORIGIN`,
`Referrer-Policy`, `Permissions-Policy`), no secrets (`.env.example` only),
quiz answers + seeds never leave the server.

## Google services (keyless)

Fonts via `next/font/google` (self-hosted at build); Maps embed +
directions link per item page (`lib/google.ts`, no API key); optional Vision
boost seam activates only with `GOOGLE_VISION_API_KEY`, otherwise the local
matcher is the single source of truth.
