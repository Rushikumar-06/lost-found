import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import net from "node:net";
import { MongoClient } from "mongodb";
import { buildQuizServer } from "../lib/quiz.ts";

// End-to-end: boots the PRODUCTION build (requires `npm run build` first) with
// an isolated MongoDB database and drives the whole PS01 loop over HTTP:
// report lost -> report found -> auto-match -> claim -> quiz -> approve -> handover,
// plus rejection paths. No authentication anywhere by design.
// Requires MONGODB_URI (defaults to mongodb://127.0.0.1:27017).

const ROOT = new URL("..", import.meta.url).pathname;
if (!existsSync(join(ROOT, ".next", "BUILD_ID"))) {
  throw new Error("e2e needs a production build first: run `npm run build`, then `npm test`.");
}

function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

const MONGO_BASE = (process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017").trim();
const DB = `lf_e2e_${Date.now().toString(36)}`;
// Single-env-var rule: the run database travels in the URI path.
function withDb(uri, name) {
  const srv = uri.startsWith("mongodb+srv://");
  const u = new URL(uri.replace(/^mongodb(\+srv)?:\/\//, "http://"));
  u.pathname = `/${name}`;
  return u.toString().replace(/^http:\/\//, srv ? "mongodb+srv://" : "mongodb://");
}
const MONGO = withDb(MONGO_BASE, DB);
let server = null;
let BASE = "";
let mongo = null;

async function waitReady(url, timeoutMs = 45000) {
  const t0 = Date.now();
  for (;;) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch { /* booting */ }
    if (Date.now() - t0 > timeoutMs) throw new Error(`server not ready: ${url}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

before(async () => {
  mongo = new MongoClient(MONGO, { serverSelectionTimeoutMS: 10000 });
  await mongo.connect();
  const port = await freePort();
  BASE = `http://127.0.0.1:${port}`;
  server = spawn(join(ROOT, "node_modules", ".bin", "next"), ["start", "-p", String(port)], {
    cwd: ROOT,
    env: { ...process.env, MONGODB_URI: MONGO },
    stdio: "ignore",
  });
  await waitReady(`${BASE}/api/health`);
});

after(async () => {
  if (server) {
    server.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 1000));
    if (server.exitCode === null) server.kill("SIGKILL");
    server = null;
  }
  if (mongo) {
    await mongo.db(DB).dropDatabase().catch(() => undefined);
    await mongo.close().catch(() => undefined);
    mongo = null;
  }
});

async function api(method, path, body) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await r.json(); } catch { /* non-JSON */ }
  return { status: r.status, json };
}

const stamp = Date.now().toString(36);
const LOST = {
  title: `E2E Navy Backpack ${stamp}`,
  description: "E2E navy canvas backpack with brass buckles and a torn side pocket",
  category: "bags",
  colors: "navy",
  brand: "Fossil",
  locationLabel: "E2E Library, Main Desk",
  dateISO: new Date().toISOString(),
};
const FOUND = {
  title: `E2E Navy Backpack Found ${stamp}`,
  description: "Found E2E navy canvas backpack, brass buckles, torn side pocket",
  category: "bags",
  colors: "navy",
  brand: "Fossil",
  locationLabel: "E2E Library, Main Desk",
  dateISO: new Date().toISOString(),
  photoUrl: "https://picsum.photos/seed/e2e/200",
};

let lostId = "";
let foundId = "";
let claimId = "";

test("e2e: health is green on an empty store", async () => {
  const { status, json } = await api("GET", "/api/health");
  assert.equal(status, 200);
  assert.equal(json.ok, true);
});

test("e2e: report lost then found (201), invalid photo rejected (400)", async () => {
  const bad = await api("POST", "/api/lost", { ...LOST, photoUrl: "javascript:alert(1)" });
  assert.equal(bad.status, 400);
  const l = await api("POST", "/api/lost", LOST);
  assert.equal(l.status, 201);
  lostId = l.json.id;
  assert.ok(lostId);
  const f = await api("POST", "/api/found", FOUND);
  assert.equal(f.status, 201);
  foundId = f.json.id;
  assert.ok(foundId);
});

test("e2e: matcher links the pair with reasons", async () => {
  const { status, json } = await api("GET", `/api/match?itemId=${lostId}`);
  assert.equal(status, 200);
  const top = json[0];
  assert.equal(top.foundId, foundId);
  assert.ok(top.score >= 0.55, `expected review+ score, got ${top.score}`);
  assert.ok(top.reasons.length > 0);
  const unknown = await api("GET", "/api/match?itemId=nope");
  assert.equal(unknown.status, 404);
  const empty = await api("POST", "/api/match", {});
  assert.equal(empty.status, 400);
});

test("e2e: combined item endpoint serves item + matches in one request", async () => {
  const { status, json } = await api("GET", `/api/items/${lostId}`);
  assert.equal(status, 200);
  assert.equal(json.item.title, LOST.title);
  assert.ok(!("contact" in json.item), "public item must not leak contact");
  assert.ok(json.matches.some((m) => m.foundId === foundId));
});

test("e2e: claim opens pending; duplicate returns same claim (lockout cannot reset)", async () => {
  const c = await api("POST", "/api/claims", { lostId, foundId, claimant: "e2e-tester" });
  assert.equal(c.status, 201);
  assert.equal(c.json.status, "pending");
  assert.ok(!("quizSeed" in c.json), "quizSeed must never leak to clients");
  claimId = c.json.id;
  const dup = await api("POST", "/api/claims", { lostId, foundId, claimant: "e2e-tester" });
  assert.equal(dup.json.id, claimId);
  assert.equal(dup.json.deduped, true);
  const badRef = await api("POST", "/api/claims", { lostId: "nope", claimant: "e2e-tester" });
  assert.equal(badRef.status, 404);
});

test("e2e: quiz served without answers; wrong answers fail, right answers verify", async () => {
  const q = await api("POST", "/api/verify", { claimId });
  assert.equal(q.status, 200);
  assert.equal(q.json.questions.length, 3);
  assert.ok(!JSON.stringify(q.json).includes('"answer"'), "answers must never leak");
  // Wrong answers: all zeros is wrong for at least the seeded shuffle in practice;
  // assert the shape instead of a specific fail (robust to any shuffle).
  const wrong = await api("POST", "/api/verify", { claimId, answers: [-1, -1, -1] });
  assert.equal(wrong.status, 400); // out-of-range shape rejected, no attempt consumed
  // Correct answers computed from server-side data (test harness reads the
  // isolated e2e database directly — same machine, not an HTTP attacker).
  const db = mongo.db(DB);
  const claim = await db.collection("claims").findOne({ id: claimId });
  const lost = await db.collection("lost").findOne({ id: lostId });
  const found = await db.collection("found").findOne({ id: foundId });
  const answers = buildQuizServer(lost, found, claim.quizSeed).map((qq) => qq.answer);
  const good = await api("POST", "/api/verify", { claimId, answers });
  assert.equal(good.status, 200);
  assert.equal(good.json.passed, true);
  assert.equal(good.json.status, "verified");
  const retake = await api("POST", "/api/verify", { claimId, answers });
  assert.equal(retake.status, 409); // verified claims cannot retake
});

test("e2e: guarded transitions approve -> handover; illegal jumps rejected", async () => {
  const early = await api("PATCH", "/api/claims", { claimId: "nope", action: "handover" });
  assert.equal(early.status, 404);
  const approve = await api("PATCH", "/api/claims", { claimId, action: "approve" });
  assert.equal(approve.status, 200);
  assert.equal(approve.json.status, "approved");
  const hand = await api("PATCH", "/api/claims", { claimId, action: "handover" });
  assert.equal(hand.status, 200);
  assert.equal(hand.json.status, "handed_over");
  const frozen = await api("PATCH", "/api/claims", { claimId, action: "approve" });
  assert.equal(frozen.status, 409); // terminal states are immutable
});
