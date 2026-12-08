# API Reference — Lost & Found Detective

Base URL: `http://localhost:3000` (dev) or the deployed host. All bodies and
responses are JSON. No authentication on any route — claimant handles are
plain labels. Rate limits (per instance, per IP): mutating routes 10–30/min.

Conventions: `400` = invalid input (message in `error`), `404` = unknown id,
`409` = illegal state transition, `429` = rate limited. Timestamps are ISO 8601.

## GET /api/health

Liveness + store reachability. Public, cheap.

```bash
curl localhost:3000/api/health
# {"ok":true,"time":"...","counts":{"lost":6,"found":6,"claims":0}}
```
`503 {"ok":false}` when MongoDB is unreachable.

## Lost & found reports

### GET /api/lost · GET /api/found

Query params (all optional): `q` (substring over title+description),
`category`, `status`, `where` (substring over location label).
Returns the public item view (contact/custody/ownerId stripped).

```bash
curl "localhost:3000/api/lost?q=wallet&category=bags"
# [{"id":"l1","kind":"lost","title":"...","location":{"label":"...","coordinates":[...]},...}]
```

### POST /api/lost · POST /api/found — 201

Creates a report (Scout-normalized: PII stripped, category inferred,
coords validated). Required: `title` (≥3 chars), `location`/`locationLabel`,
`dateISO` (valid, not absurd). Optional: `description` (≤2000), `category`,
`brand` (≤80), `colors`, `contact` (lost) / `custody` (found),
`photoUrl` (must be `http(s)`, ≤500 chars).

```bash
curl -X POST localhost:3000/api/lost -H 'Content-Type: application/json' -d '{
  "title":"Black leather wallet","location":"Library, Main Desk",
  "dateISO":"2026-12-06T10:00:00.000Z","brand":"Fossil","colors":"black, brown"}'
# 201 {"id":"lost_...","kind":"lost",...}
```

## GET /api/match?itemId=\<id> · POST /api/match { lostId }

Ranked candidates with explanations. `400` without id, `404` unknown id.

```bash
curl "localhost:3000/api/match?itemId=l1"
# [{"foundId":"f1","score":0.9,"tier":"likely",
#   "reasons":["descriptions share: black, leather, wallet",...],
#   "match":{"id":"...","confidence":0.9,"tier":"likely","explanation":{...}}}]
```

## GET /api/items/[id]

Item + ranked matches in one response (what the detail page uses).
`404 {"error":"unknown item id"}`.

```bash
curl localhost:3000/api/items/l1
# {"item":{...public view...,"kind":"lost"},"matches":[...same shape as /api/match...]}
```

## Claims — POST /api/claims — 201

Opens a claim (`pending`). Requires existing `lostId` (+ optional `foundId`,
both validated 404). Same live triple returns the existing claim
(`{...claim,"deduped":true}`) so quiz lockout can't be reset. `quizSeed`
is never exposed.

```bash
curl -X POST localhost:3000/api/claims -H 'Content-Type: application/json' \
  -d '{"lostId":"l1","foundId":"f1","claimant":"you@campus.edu"}'
# 201 {"id":"claim_...","status":"pending","attempts":0,...}
```

## GET /api/claims[?claimant=\<handle>]

Lists claims (optionally filtered). Responses never include `quizSeed`.

## PATCH /api/claims — state machine (409 on illegal jumps)

`{"claimId","action":"approve"|"reject"|"handover"}`. `approve` needs
`verified`, `handover` needs `approved`; `handed_over`/`rejected` are terminal.

## POST /api/verify — ownership quiz

- `{ claimId }` → `200 { questions:[{key,label,choices}×3], attemptsLeft }`
  (answers never included; 409 when the claim isn't `pending`).
- `{ claimId, answers:[i,j,k] }` → `200 { score, passed, attemptsLeft, status }`.
  Answers must be an exact-length array of in-range indexes (`400` otherwise);
  two fails → `403 { locked:true }`.

## GET /api/notifications?to=\<handle> · POST /api/notify

Poll the local notification log, or append (`{to,event,message?,payload?}`
→ 201). Rate-limited; plain-handle demo model.
