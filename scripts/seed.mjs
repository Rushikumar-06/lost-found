// Standalone idempotent seed (plain JS: `npm run seed` runs without a TS loader).
// Inserts the rows from lib/seed-data.json into MongoDB — edit that file.
// Requires MONGODB_URI (see .env.example). Safe to re-run: only empty
// collections are seeded.
import { readFile } from "node:fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { MongoClient } from "mongodb";

const uri = (process.env.MONGODB_URI ?? "").trim();
if (!uri) {
  console.error("MONGODB_URI is not set (e.g. mongodb://127.0.0.1:27017 or a MongoDB Atlas URI)");
  process.exit(1);
}
// Database comes from the URI path, else the "lost_found" default.
const dbName = (() => {
  const m = /^mongodb(\+srv)?:\/\/[^/]*\/([^?]*)/.exec(uri);
  const raw = ((m && m[2]) || "").split("/")[0].trim();
  return raw ? decodeURIComponent(raw) : "lost_found";
})();

const here = path.dirname(fileURLToPath(import.meta.url));
const { campus: CAMPUS, lostDefs, foundDefs } = JSON.parse(
  await readFile(path.join(here, "..", "lib", "seed-data.json"), "utf8")
);
const pic = (seed) => `https://picsum.photos/seed/${seed}/600/400`;
// Must mirror stableAhash() in src/matching.ts: distinct valid 16-hex per id.
const fnv32 = (s, seed) => {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const stableAhash = (seed) =>
  fnv32(seed, 2166136261).toString(16).padStart(8, "0") + fnv32(seed, 424242).toString(16).padStart(8, "0");
const iso = (ago) => new Date(Date.now() - ago * 86_400_000).toISOString();
function mk(kind, [id, title, category, description, colors, brand, ago, loc]) {
  const [label, coords] = CAMPUS[loc % CAMPUS.length];
  const base = {
    id, title, description, category, colors,
    ...(brand ? { brand } : {}), lostOrFoundAt: iso(ago),
    location: { label, coordinates: coords },
    photos: [{ url: pic(id), ahash: stableAhash(id), colorHist: [] }],
    status: "open", createdAt: iso(ago),
  };
  return kind === "lost"
    ? { ...base, kind, ownerId: "seed", contact: "seed@campus.edu" }
    : { ...base, kind, ownerId: "seed", custody: `${label} desk` };
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
await client.connect();
const db = client.db(dbName);
await Promise.all([
  db.collection("lost").createIndex({ id: 1 }, { unique: true }),
  db.collection("found").createIndex({ id: 1 }, { unique: true }),
  db.collection("claims").createIndex({ id: 1 }, { unique: true }),
]);
const seeded = [];
for (const [name, rows] of [["lost", lostDefs.map((d) => mk("lost", d))], ["found", foundDefs.map((d) => mk("found", d))]]) {
  const count = await db.collection(name).countDocuments();
  if (count === 0) {
    await db.collection(name).insertMany(rows);
    seeded.push(name);
  }
}
await client.close();
console.log(`seed: ${seeded.length ? seeded.join(", ") : "already seeded, nothing to do"}`);
