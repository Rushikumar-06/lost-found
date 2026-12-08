import { test } from "node:test";
import assert from "node:assert/strict";
import { mapDirectionsUrl, mapEmbedUrl, visionConfig, visionLabelBoost } from "../lib/google.ts";

test("google maps embed is keyless and query-bound", () => {
  const url = mapEmbedUrl("Library, Main Desk");
  assert.ok(url.startsWith("https://maps.google.com/maps?"));
  assert.ok(url.includes("output=embed"));
  assert.ok(url.includes(encodeURIComponent("Library, Main Desk")));
  assert.ok(!url.includes("key="), "must not require an API key");
});

test("google maps directions link points at google", () => {
  const url = mapDirectionsUrl("Library");
  assert.ok(url.startsWith("https://www.google.com/maps/search/"));
});

test("vision boost is disabled without a key and never blocks matching", async () => {
  delete process.env.GOOGLE_VISION_API_KEY;
  assert.equal(visionConfig().enabled, false);
  assert.equal(await visionLabelBoost("https://picsum.photos/200"), null);
});
