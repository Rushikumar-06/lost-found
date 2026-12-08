// Standalone idempotent seed (plain JS: `npm run seed` runs without a TS loader).
// Reads the same rows as lib/seed.ts from lib/seed-data.json — edit that file.
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const dir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
const here = path.dirname(fileURLToPath(import.meta.url));
const { campus: CAMPUS, lostDefs, foundDefs } = JSON.parse(
  await fs.readFile(path.join(here, "..", "lib", "seed-data.json"), "utf8")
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
const seeded = [];
for (const [name, rows] of [["lost.json", lostDefs.map((d) => mk("lost", d))], ["found.json", foundDefs.map((d) => mk("found", d))]]) {
  const p = path.join(dir, name);
  let needs = true;
  try { needs = JSON.parse(await fs.readFile(p, "utf8")).length === 0; } catch { needs = true; }
  if (needs) {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(p, JSON.stringify(rows, null, 2));
    seeded.push(name);
  }
}
for (const name of ["claims.json", "notifications.json"]) {
  try { await fs.access(path.join(dir, name)); } catch {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, name), "[]");
    seeded.push(name);
  }
}
console.log(`seed: ${seeded.length ? seeded.join(", ") : "already seeded, nothing to do"}`);
