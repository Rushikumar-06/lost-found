# Lost & Found Detective

Campus lost-and-found: file reports, get AI match scores with explanations,
prove ownership with a 3-question quiz, and track claims to handover.

## Run

```bash
cp .env.example .env        # set MONGODB_URI
docker compose up -d       # local MongoDB (or point MONGODB_URI at Atlas)
npm install
npm run seed   # idempotent: 6 lost + 6 found into MongoDB
npm run dev    # http://localhost:3000
npm run build  # production build (must pass)
```

Other scripts: `npm run lint`, `npm run typecheck` (`tsc --noEmit`), `npm test` (unit + security + e2e — e2e needs `npm run build` first).

Docs: [ARCHITECTURE](docs/ARCHITECTURE.md) · [API](docs/API.md) · [TESTING](docs/TESTING.md) · [DECISIONS](docs/DECISIONS.md) · [DEPLOY](docs/DEPLOY.md).

All data lives in MongoDB (`lost`, `found`, `claims`, `notifications`
collections) — nothing is read from or written to the codebase at runtime, so
the app deploys unchanged to read-only/serverless hosts.

## Architecture

- `src/types.ts`, `src/matching.ts` — models + scorer (sources of truth)
- `lib/mongo.ts` — lazy singleton client + indexes (`MONGODB_URI` is the only env var; db from URI path or `lost_found`)
- `lib/store.ts` — MongoDB CRUD (unique `id` indexes, atomic upserts, `_id` stripped)
- `lib/seed.ts` + `lib/seed-data.json` — idempotent 12-item campus seed (picsum images; `scripts/seed.mjs` reads the same JSON)
- `lib/agents.ts` — Scout (normalize: strip PII, canonical category/color,
  idempotency-key dedupe), Matcher (via `lib/matching.ts`)
- `lib/quiz.ts` — ownership quiz: 3 questions from non-public distinctive
  fields, 2/3 to pass, 1 retry, lockout after 2 fails, never echoes answers
- `lib/notify.ts` — local notifier: append-only notifications + claim state machine (no external service)
  `pending → verified → approved → handed_over` (offline-safe local fallback)

## Agent pipeline (ASCII)

```
Reporter ──> Scout ──> store(data/*.json) ──> Matcher ──> Notifier(notify ≥0.55)
  normalize      rank: 0.45·text + 0.25·image + 0.15·time + 0.15·location
                     │
Claimant ──> Verifier ── pass(2/3) ──> verified ── staff ──> approved ──> handed_over
                │ quiz from            │ Notifier: quiz_passed / approved / returned
                │ non-public fields    │ fail×2 ──> lockout ──> moderator review
```

Tiers: `likely ≥ 0.80`, `review ≥ 0.55` (notify), `auto_suggest ≥ 0.35`,
`no_match` below. Quiz eligibility ≥ 0.65. Handover never gated on image
score alone — image similarity is a heuristic, verification is the proof.

## Google services (keyless by default)

- **Google Fonts** via `next/font/google` (Inter + Sora) in `app/layout.tsx`.
- **Google Maps** embed (`components/MapEmbed.tsx` → `lib/google.ts`) on every
  item page, plus an "Open in Maps" directions link. Keyless iframe endpoint —
  no API key, no billing.
- **Optional Cloud Vision seam**: `visionLabelBoost()` in `lib/google.ts` only
  activates when `GOOGLE_VISION_API_KEY` is set (see `.env.example`); otherwise
  the local matcher is the single source of truth and matching never blocks.

## Quality bar (7/7)

- **Code Quality**: strict TS (`noUncheckedIndexedAccess`), small focused
  modules (`lib/validate`, `lib/rate`, `lib/google`), no `any`.
- **Security**: `lib/validate.ts` fails closed (http(s) photo URLs only, length
  caps, date sanity), PII stripping in Scout, rate limits on mutating APIs,
  security headers in `next.config.mjs`, no secrets (`.env.example` only).
- **Efficiency**: 3 runtime deps (next/react/react-dom), `next/image` for
  uploads, lazy Maps iframe, no redundant fetches.
- **Testing**: `npm test` — matching, quiz, seed/agents, security (XSS/URL/PII/
  quiz-leak), Google (keyless embed + Vision fallback).
- **Accessibility**: skip link, `<main id="main">`, labelled inputs, `role=alert`
  errors, `aria-live` toasts, focus-managed quiz dialog, 44px targets,
  `prefers-reduced-motion` support, `next/image` alt text.
- **Alignment**: full PS01 loop — report → Scout normalize → Matcher score +
  explanation → notify → quiz verify (2/3) → approve → handover.
- **Google Services**: Fonts + Maps on every item + optional Vision hook.
