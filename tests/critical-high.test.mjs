import { test } from "node:test";
import assert from "node:assert/strict";
import { findLiveClaim, transitionClaim } from "../lib/claims.ts";
import { buildQuiz, buildQuizServer } from "../lib/quiz.ts";
import { imageSimilarity, locationScore, matchItems, randomAhash, stableAhash } from "../src/matching.ts";
import { normalizeReport } from "../lib/agents.ts";
import { publicItem } from "../lib/store.ts";

// --- HIGH-3: terminal-state machine ---

test("claim transitions: handed_over/rejected immutable, approve/reject/handover guarded", () => {
  assert.deepEqual(transitionClaim({ status: "pending" }, "approve").ok, false);
  assert.deepEqual(transitionClaim({ status: "verified" }, "approve"), { ok: true, status: 200 });
  assert.deepEqual(transitionClaim({ status: "pending" }, "reject"), { ok: true, status: 200 });
  assert.deepEqual(transitionClaim({ status: "verified" }, "reject"), { ok: true, status: 200 });
  assert.equal(transitionClaim({ status: "approved" }, "reject").status, 409);
  assert.equal(transitionClaim({ status: "handed_over" }, "reject").status, 409);
  assert.equal(transitionClaim({ status: "verified" }, "handover").status, 409);
  assert.deepEqual(transitionClaim({ status: "approved" }, "handover"), { ok: true, status: 200 });
  assert.equal(transitionClaim({ status: "handed_over" }, "handover").status, 409);
  assert.equal(transitionClaim({ status: "rejected" }, "approve").status, 409);
  assert.equal(transitionClaim({ status: "handed_over" }, "approve").status, 409);
});

// --- CRITICAL-4: no fresh-claim lockout reset ---

test("findLiveClaim dedupes pending/verified triples only", () => {
  const claims = [
    { id: "c1", lostId: "l1", foundId: "f1", claimant: "u", status: "pending" },
    { id: "c2", lostId: "l2", foundId: "f2", claimant: "u", status: "rejected" },
  ];
  const t = { lostId: "l1", foundId: "f1", claimant: "u" };
  assert.equal(findLiveClaim(claims, t).id, "c1");
  assert.equal(findLiveClaim([{ ...claims[0], status: "verified" }], t).id, "c1");
  assert.equal(findLiveClaim(claims, { ...t, claimant: "other" }), undefined);
  assert.equal(findLiveClaim(claims, { lostId: "l2", foundId: "f2", claimant: "u" }), undefined);
  assert.equal(findLiveClaim(claims, { lostId: "l1", foundId: null, claimant: "u" }), undefined);
});

// --- CRITICAL-3: per-claim quiz seed ---

const qlost = {
  id: "l1", kind: "lost", ownerId: "u", title: "Blue iPhone",
  description: "Blue iPhone 13 in silicone case", category: "electronics",
  colors: ["blue"], brand: "Apple", lostOrFoundAt: new Date().toISOString(),
  location: { label: "Library, Main Desk", coordinates: [77.209, 28.6139] },
  photos: [], status: "open", createdAt: new Date().toISOString(), contact: "a@campus.edu",
};
const qfound = { ...qlost, id: "f1", kind: "found", custody: "Library desk" };

test("quiz is deterministic per seed but unpredictable across claims", () => {
  const a = buildQuizServer(qlost, qfound, "seed-A");
  const b = buildQuizServer(qlost, qfound, "seed-A");
  assert.deepEqual(a, b);
  const orders = new Set();
  for (let i = 0; i < 10; i++) {
    orders.add(buildQuizServer(qlost, qfound, `claim-seed-${i}`).map((q) => q.key).join(","));
  }
  assert.ok(orders.size > 1, "different claim seeds must sample/order questions differently");
  for (const q of a) assert.ok(q.answer >= 0 && q.answer < q.choices.length);
  for (const q of buildQuiz(qlost, qfound, "seed-A")) assert.ok(!("answer" in q));
});

// --- HIGH-5: phantom image similarity ---

test("imageSimilarity rejects placeholder/malformed hashes", () => {
  const bad = [{ url: "u", ahash: "placeholder", colorHist: [] }];
  const bad2 = [{ url: "u", ahash: "user", colorHist: [] }];
  const good = [{ url: "u", ahash: "a3f5c7e91b2d4086", colorHist: [] }];
  assert.equal(imageSimilarity([], good), null);
  assert.equal(imageSimilarity(bad, bad2), null);
  assert.equal(imageSimilarity(bad, good), null);
  const same = imageSimilarity(good, [{ url: "v", ahash: "a3f5c7e91b2d4086", colorHist: [] }]);
  assert.ok(same !== null && same > 0.5, `identical hashes must score, got ${same}`);
  assert.match(stableAhash("seed-1"), /^[0-9a-f]{16}$/);
  assert.notEqual(stableAhash("seed-1"), stableAhash("seed-2"));
  assert.match(randomAhash(), /^[0-9a-f]{16}$/);
  assert.notEqual(randomAhash(), randomAhash());
});

// --- HIGH-6: NaN coordinates ---

test("normalizeReport rejects malformed/out-of-range coords, defaults when absent", () => {
  const base = { kind: "lost", title: "Wallet", locationLabel: "Library", dateISO: new Date().toISOString() };
  const dflt = normalizeReport({ ...base });
  assert.deepEqual(dflt.location.coordinates, [77.209, 28.6139]);
  assert.throws(() => normalizeReport({ ...base, lat: "abc" }), /invalid lat/);
  assert.throws(() => normalizeReport({ ...base, lng: NaN }), /invalid lng/);
  assert.throws(() => normalizeReport({ ...base, lat: 91, lng: 0 }), /invalid lat/);
  assert.throws(() => normalizeReport({ ...base, lat: 0, lng: 200 }), /invalid lng/);
  const ok = normalizeReport({ ...base, lat: 28.6, lng: 77.2 });
  assert.deepEqual(ok.location.coordinates, [77.2, 28.6]);
});

test("locationScore and matchItems never yield NaN", () => {
  const bad = { ...qlost, location: { label: "X", coordinates: [NaN, NaN] } };
  assert.equal(locationScore(bad, qfound), 0);
  const m = matchItems(bad, { ...qfound, location: { label: "Y", coordinates: [NaN, NaN] } }, "m-nan");
  assert.ok(Number.isFinite(m.confidence), `confidence must be finite, got ${m.confidence}`);
});

// --- HIGH-1: public views strip handles ---

test("publicItem strips contact/custody/ownerId", () => {
  const pub = publicItem({ ...qlost, custody: "desk" });
  assert.ok(!("contact" in pub) && !("custody" in pub) && !("ownerId" in pub));
  assert.equal(pub.title, "Blue iPhone");
});
