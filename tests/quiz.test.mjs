import { test } from "node:test";
import assert from "node:assert/strict";
import { buildQuiz, buildQuizServer, scoreQuiz } from "../lib/quiz.ts";

const lost = {
  id: "t1", kind: "lost", ownerId: "o", title: "Blue iPhone",
  description: "Blue iPhone 13 in silicone case", category: "electronics",
  colors: ["blue"], brand: "Apple", lostOrFoundAt: new Date().toISOString(),
  location: { label: "Library, Main Desk", coordinates: [77.209, 28.6139] },
  photos: [], status: "open", createdAt: new Date().toISOString(), contact: "a@campus.edu",
};
const found = { ...lost, id: "f1", kind: "found", custody: "Library desk" };

test("buildQuiz returns 3 questions with the answer index stripped", () => {
  const qs = buildQuiz(lost, found);
  assert.equal(qs.length, 3);
  for (const q of qs) {
    assert.ok(!("answer" in q), "client questions must not carry answers");
    assert.ok(q.key && q.label && q.choices.length >= 2);
  }
});

test("buildQuizServer is deterministic and answers point at choices", () => {
  const a = buildQuizServer(lost, found);
  const b = buildQuizServer(lost, found);
  assert.deepEqual(a.map((q) => q.choices), b.map((q) => q.choices));
  for (const q of a) assert.ok(q.answer >= 0 && q.answer < q.choices.length);
});

test("scoreQuiz passes at 2/3, fails below", () => {
  const full = buildQuizServer(lost, found);
  const correct = full.map((q) => q.answer);
  assert.equal(scoreQuiz(full, correct).passed, true);
  assert.equal(scoreQuiz(full, full.map(() => -1)).passed, false);
  assert.equal(scoreQuiz(full, [correct[0], correct[1], -1]).passed, true);
  assert.equal(scoreQuiz(full, [correct[0], -1, -1]).passed, false);
});
