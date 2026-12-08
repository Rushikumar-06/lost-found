import { test } from "node:test";
import assert from "node:assert/strict";
import { isHttpUrl, validateReportBody } from "../lib/validate.ts";
import { normalizeReport } from "../lib/agents.ts";
import { buildQuiz, buildQuizServer } from "../lib/quiz.ts";

test("isHttpUrl fails closed on dangerous schemes", () => {
  assert.equal(isHttpUrl("https://picsum.photos/200"), true);
  assert.equal(isHttpUrl("http://example.com/a.jpg"), true);
  assert.equal(isHttpUrl("javascript:alert(1)"), false);
  assert.equal(isHttpUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isHttpUrl("ftp://example.com/f"), false);
  assert.equal(isHttpUrl("not a url"), false);
  assert.equal(isHttpUrl(""), false);
});

test("validateReportBody rejects bad photoUrl and bad dates", () => {
  const good = {
    title: "Black wallet", locationLabel: "Library",
    dateISO: new Date().toISOString(), photoUrl: "https://picsum.photos/200",
  };
  assert.doesNotThrow(() => validateReportBody(good));
  assert.throws(() => validateReportBody({ ...good, photoUrl: "javascript:alert(1)" }), /photoUrl/);
  assert.throws(() => validateReportBody({ ...good, dateISO: "not-a-date" }), /date/);
  assert.throws(() => validateReportBody({ ...good, title: "ab" }), /title/);
});

test("normalizeReport still strips PII after validation", () => {
  const n = normalizeReport({
    kind: "lost", title: "Wallet", description: "call me at test@example.com please",
    locationLabel: "Library", dateISO: new Date().toISOString(),
  });
  assert.ok(!n.description.includes("test@example.com"));
});

test("quiz answers are never exposed to the client payload", () => {
  const lost = {
    id: "l1", kind: "lost", ownerId: "u", title: "Black wallet", description: "d",
    category: "bags", colors: ["black"], brand: "Fossil",
    lostOrFoundAt: new Date().toISOString(),
    location: { label: "Library, Main Desk", coordinates: [77.209, 28.6139] },
    photos: [], status: "open", createdAt: new Date().toISOString(), contact: "anon",
  };
  const found = { ...lost, id: "f1", kind: "found", custody: "desk" };
  const client = buildQuiz(lost, found);
  for (const q of client) assert.ok(!("answer" in q), "client question leaks answer");
  const server = buildQuizServer(lost, found);
  assert.equal(server.length, 3);
});
