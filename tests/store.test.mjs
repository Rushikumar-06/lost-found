import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoClient } from "mongodb";

// Store concurrency: parallel writers must all persist, and racing duplicate
// ids must resolve to exactly one winner via the unique index (no lost writes,
// no silent overwrites). Requires MONGODB_URI (defaults to localhost).
// Each test file uses its own database and drops it afterwards.

const MONGO = (process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017").trim();
const DB = `lf_store_${Date.now().toString(36)}`;
process.env.MONGODB_URI = withDb(MONGO, DB);

function withDb(uri, name) {
  const srv = uri.startsWith("mongodb+srv://");
  const u = new URL(uri.replace(/^mongodb(\+srv)?:\/\//, "http://"));
  u.pathname = `/${name}`;
  return u.toString().replace(/^http:\/\//, srv ? "mongodb+srv://" : "mongodb://");
}

const { createLost, listLost, upsertClaim, listClaims } = await import("../lib/store.ts");

const item = (id) => ({
  id, kind: "lost", ownerId: "t", title: `Load item ${id}`,
  description: "concurrency probe", category: "other", colors: [],
  lostOrFoundAt: new Date().toISOString(),
  location: { label: "Lab", coordinates: [77.2, 28.6] },
  photos: [], status: "open", createdAt: new Date().toISOString(), contact: "t",
});

let admin;
before(async () => {
  admin = new MongoClient(MONGO, { serverSelectionTimeoutMS: 10000 });
  await admin.connect();
});

after(async () => {
  if (admin) {
    await admin.db(DB).dropDatabase().catch(() => undefined);
    await admin.close().catch(() => undefined);
  }
});

test("parallel distinct creates all persist", async () => {
  const ids = Array.from({ length: 20 }, (_, i) => `load_${i}`);
  await Promise.all(ids.map((id) => createLost(item(id))));
  const all = await listLost();
  assert.equal(all.length, 20);
  assert.deepEqual(new Set(all.map((l) => l.id)), new Set(ids));
});

test("racing duplicate ids resolve to exactly one winner", async () => {
  const results = await Promise.allSettled(
    Array.from({ length: 5 }, () => createLost(item("race_1"))),
  );
  const won = results.filter((r) => r.status === "fulfilled").length;
  const dupes = results.filter(
    (r) => r.status === "rejected" && String(r.reason).includes("duplicate id"),
  ).length;
  assert.equal(won, 1);
  assert.equal(dupes, 4);
});

test("parallel claim upserts converge on one record", async () => {
  const base = {
    id: "claim_race", matchId: "", verificationId: "", claimantId: "u",
    lostId: "l1", foundId: null, claimant: "u", quizScore: null,
    attempts: 0, status: "pending", createdAt: new Date().toISOString(), quizSeed: "s",
  };
  await Promise.all(
    Array.from({ length: 10 }, (_, i) => upsertClaim({ ...base, attempts: i })),
  );
  const all = await listClaims();
  assert.equal(all.length, 1);
  assert.ok(all[0].attempts >= 0 && all[0].attempts < 10);
});
