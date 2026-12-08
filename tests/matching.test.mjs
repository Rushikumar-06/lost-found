import { test } from "node:test";
import assert from "node:assert/strict";
import { matchItems, rankMatches, tierFor, WEIGHTS } from "../src/matching.ts";

const day = 86_400_000;
const now = Date.now();
const base = {
  ownerId: "seed", colors: ["black"], brand: "Fossil", photos: [],
  status: "open", createdAt: new Date(now - 2 * day).toISOString(),
};
const lost = {
  ...base, id: "l1", kind: "lost", title: "Black leather wallet",
  description: "Lost black leather bifold wallet with cards", category: "bags",
  lostOrFoundAt: new Date(now - 2 * day).toISOString(),
  location: { label: "Library, Main Desk", coordinates: [77.209, 28.6139] },
  contact: "seed@campus.edu",
};
const walletFound = {
  ...base, id: "f1", kind: "found", title: "Black bifold wallet",
  description: "Found black leather wallet, cards inside", category: "bags",
  lostOrFoundAt: new Date(now - 2 * day).toISOString(),
  location: { label: "Library, Main Desk", coordinates: [77.209, 28.6139] },
  custody: "Library desk",
};
const unrelated = {
  ...base, id: "f9", kind: "found", title: "Orange water bottle",
  description: "Orange steel water bottle", category: "other", colors: ["orange"], brand: "Milton",
  lostOrFoundAt: new Date(now - 90 * day).toISOString(),
  location: { label: "Far Away Depot", coordinates: [0, 0] },
  custody: "Depot",
};

test("weights sum to 1 and tier boundaries hold", () => {
  assert.equal(WEIGHTS.text + WEIGHTS.image + WEIGHTS.time + WEIGHTS.location, 1);
  assert.equal(tierFor(0.8), "likely");
  assert.equal(tierFor(0.55), "review");
  assert.equal(tierFor(0.35), "auto_suggest");
  assert.equal(tierFor(0.34), "no_match");
});

test("matchItems explains a wallet pair with reasons", () => {
  const m = matchItems(lost, walletFound, "m-test");
  assert.ok(m.confidence > 0.35, `expected a suggestive score, got ${m.confidence}`);
  assert.notEqual(m.tier, "no_match");
  assert.ok(m.explanation.reasons.length > 0);
});

test("rankMatches drops no_match and sorts best-first", () => {
  const ranked = rankMatches(lost, [unrelated, walletFound]);
  assert.ok(ranked.every((m) => m.tier !== "no_match"));
  assert.equal(ranked[0].foundId, "f1");
  assert.ok(ranked.find((m) => m.foundId === "f9") === undefined, "unrelated bottle is no_match");
});
