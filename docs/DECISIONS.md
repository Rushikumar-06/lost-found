# Decisions (ADRs)

## 1. No authentication — plain handles (binding)

No login, sessions, tokens, or per-user secrets anywhere in the app. Claimant
handles (`you@campus.edu`, `anon`) are display labels, not identities; the
admin desk approves handovers in person after the ownership quiz passes.
A staff-token scheme was built, evaluated, and **removed**: it added a secret
without a login system to protect it, broke the demo desk flow when unset,
and contradicted the product constraint. Abuse control = rate limits +
quiz lockout + claim dedupe, not credentials.

## 2. File store over a database

Single-file JSON per collection with atomic tmp+rename writes and an
in-process queue. Rationale: zero setup, offline-first demo, gitignored data.
Accepted limits (documented, not hidden): no cross-instance locking, full-file
rewrite per write, no pagination — fine at campus scale, wrong for multi-node.

## 3. quizSeed secrecy

Quiz question order/subset is randomized per claim with a server-side seed that
**never leaves the server** (stripped from every claim response). Even with the
seed, answers still require the non-public item details — but hiding the seed
removes question-prediction entirely.

## 4. Image similarity is advisory, never decisive

Photo scores influence ranking but handover requires passing the ownership
quiz. Placeholder/malformed hashes score `null`; missing photos fall back to
the text signal. Rationale: photos are the easiest signal to fake.

## 5. Google services stay keyless

Fonts (self-hosted via next/font), Maps embed (keyless iframe), optional
Vision seam that degrades to `null` without a key. The app must build, run,
and pass all tests with no network and no keys.

## 6. Scoring weights are explicit, not tuned

`0.45 text / 0.25 image / 0.15 time / 0.15 location` with tier cutoffs
0.80 / 0.55 / 0.35. Uncalibrated on real data — stated in code and docs rather
than presented as tuned. Recalibrate from real report pairs before relying on
the `review` threshold for notifications.
