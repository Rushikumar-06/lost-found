# Testing

All suites run with zero dependencies beyond Node: `npm test`
(`node --test tests/*.test.mjs`).

| File | What it proves |
|---|---|
| tests/matching.test.mjs | Weights sum to 1, tier boundaries, wallet-pair reasons, `rankMatches` drops `no_match` and sorts best-first |
| tests/quiz.test.mjs | Client payload never contains `answer`, server quiz deterministic per seed, 2/3 scoring |
| tests/seed-agents.test.mjs | Seed ships 6+6 unique ids, no personal names, Scout PII strip + category inference, required-field rejection |
| tests/security.test.mjs | `isHttpUrl` fails closed (`javascript:`/`data:`/ftp rejected), bad photoUrl/date/title rejected, answers never leak |
| tests/google.test.mjs | Maps embed is keyless + query-bound, directions URL shape, Vision boost disabled without key |
| tests/critical-high.test.mjs | Claim transitions (terminal immutability, approve/reject/handover guards), live-claim dedupe, per-seed quiz sampling, placeholder-hash rejection, NaN coords, public-view stripping |
| tests/e2e.test.mjs | Full PS01 journey over HTTP against the **production build** (see below) |

## E2E (tests/e2e.test.mjs)

Boots `next start` on an ephemeral port with an isolated `lf_e2e_*` database (name travels in `MONGODB_URI`), then
drives the whole loop: health → report lost → report found → auto-match ≥ 0.55
with reasons → combined item endpoint (no contact leak) → claim opens pending
(no `quizSeed` leak) → duplicate claim deduped → quiz served answer-free →
malformed answers 400 → correct answers verify → retake 409 → approve →
handover → terminal 409. Plus negatives: bad photoUrl 400, unknown ids 404,
unknown match 404.

Requires a production build first: `npm run build && npm test`.
The server is killed and the temp dir removed in `after()`; the repo `data/`
is untouched. Skipped automatically if `.next/BUILD_ID` is absent (loud
failure, not a silent pass).

## Gates (run in this order)

```bash
npm run typecheck   # tsc --noEmit, strict + noUncheckedIndexedAccess
npm run lint        # next lint — must be zero warnings
npm run build       # production build — must compile + collect all routes
npm test            # full suite incl. e2e (needs the build above)
npm run seed        # idempotent 6 lost + 6 found (safe to re-run)
```
