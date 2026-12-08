import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeReport } from "../lib/agents.ts";

const seedData = JSON.parse(await readFile(new URL("../lib/seed-data.json", import.meta.url), "utf8"));

test("seed ships 6 lost + 6 found with unique ids and no personal names", () => {
  assert.equal(seedData.lostDefs.length, 6);
  assert.equal(seedData.foundDefs.length, 6);
  const ids = [...seedData.lostDefs, ...seedData.foundDefs].map((d) => d[0]);
  assert.equal(new Set(ids).size, ids.length);
  for (const d of [...seedData.lostDefs, ...seedData.foundDefs]) {
    const text = `${d[1]} ${d[3]}`;
    assert.ok(!/\b[A-Z]\.\s+[A-Z][a-z]+\b/.test(text), `personal name in seed: ${d[0]}`);
  }
});

test("normalizeReport strips PII and canonicalizes category", () => {
  const n = normalizeReport({
    kind: "lost", title: "phone", locationLabel: "Library",
    dateISO: new Date().toISOString(),
    description: "call me at j@x.com or +1 555-123-4567",
  });
  assert.equal(n.category, "electronics");
  assert.ok(!n.description.includes("j@x.com"));
  assert.ok(!n.description.includes("555-123"));
});

test("normalizeReport rejects reports without title/location/date", () => {
  assert.throws(() => normalizeReport({ kind: "lost", title: " ", locationLabel: "L", dateISO: new Date().toISOString() }), /title/);
  assert.throws(() => normalizeReport({ kind: "lost", title: "x", locationLabel: " ", dateISO: new Date().toISOString() }), /location/);
  assert.throws(() => normalizeReport({ kind: "lost", title: "x", locationLabel: "L", dateISO: "not-a-date" }), /date/);
});
