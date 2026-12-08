import type { FoundItem, LostItem } from "./types";

export interface QuizQuestion {
  key: string;
  label: string;
  choices: string[];
  /** index of correct choice — never sent to the client */
  answer: number;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function distractors(correct: string, pool: string[]): string[] {
  const others = pool.filter((p) => p.toLowerCase() !== correct.toLowerCase());
  const h = hash(correct);
  const picks: string[] = [];
  for (let i = 0; others.length > 0 && picks.length < 2; i++) {
    picks.push(others[(h + i * 3) % others.length]!);
  }
  while (picks.length < 2) picks.push("None of these");
  return picks;
}

/** Per-claim unpredictable seed (stored on the claim, never sent to the client). */
export function newQuizSeed(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "");
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 2 ** 52).toString(36)}`;
}

const CATEGORIES = ["electronics", "jewelry", "documents", "keys", "bags", "clothing", "pets", "other"];

/**
 * Full quiz with answers (server-side only). Never send this to the client.
 * Shuffled per claim: `seed` must be the claim's server-side quizSeed so choice
 * positions and the sampled question subset are unpredictable from the item id.
 */
export function buildQuizServer(lost: LostItem, _found: FoundItem, seed: string = lost.id): QuizQuestion[] {
  const pool: QuizQuestion[] = [];
  if (lost.colors.length > 0) {
    const correct = lost.colors[0]!;
    const choicesPool = ["black", "white", "red", "blue", "green", "grey", "brown", "silver", "gold", "navy", "orange", "pink"];
    const choices = shuffle([correct, ...distractors(correct, choicesPool)], hash(`${seed}:color`));
    pool.push({ key: "color", label: "What is the primary color of the item?", choices, answer: choices.indexOf(correct) });
  }
  if (lost.brand) {
    const brandPool = ["Apple", "Nike", "Fossil", "Milton", "Samsung", "Adidas", "Unknown / no brand"];
    const choices = shuffle([lost.brand, ...distractors(lost.brand, brandPool)], hash(`${seed}:brand`));
    pool.push({ key: "brand", label: "What brand is the item?", choices, answer: choices.indexOf(lost.brand) });
  }
  {
    const label = lost.location.label;
    const locPool = ["Library, Main Desk", "Cafeteria, Table 12", "Sports Complex, Locker Room", "Auditorium, Row F", "Hostel B, Lobby", "Science Block, Room 204"];
    const choices = shuffle([label, ...distractors(label, locPool)], hash(`${seed}:loc`));
    pool.push({ key: "location", label: "Where did you lose it?", choices, answer: choices.indexOf(label) });
  }
  {
    const choices = shuffle([lost.title, "None of these", "Not sure"], hash(`${seed}:title`));
    pool.push({ key: "title", label: "Which title matches your item?", choices, answer: choices.indexOf(lost.title) });
  }
  {
    const choices = shuffle([lost.category, ...distractors(lost.category, CATEGORIES)], hash(`${seed}:category`));
    pool.push({ key: "category", label: "Which category best describes the item?", choices, answer: choices.indexOf(lost.category) });
  }
  // Sample 3 of the pool with the claim seed: a GET-only observer of the lost
  // record can no longer predict which questions (or positions) a claim gets.
  return shuffle(pool, hash(`${seed}:pool`)).slice(0, 3);
}

/** Build 3 ownership questions with the answer index stripped (safe for the client). */
export function buildQuiz(lost: LostItem, found: FoundItem, seed?: string): Omit<QuizQuestion, "answer">[] {
  return buildQuizServer(lost, found, seed ?? lost.id).map((q) => ({ key: q.key, label: q.label, choices: q.choices }));
}

function shuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = (seed + i * 7) % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** Score answers: pass requires >= 2/3 correct. */
export function scoreQuiz(questions: QuizQuestion[], answers: number[]): { score: number; passed: boolean } {
  let correct = 0;
  questions.forEach((q, i) => { if (answers[i] === q.answer) correct++; });
  const score = correct / Math.max(1, questions.length);
  return { score: Math.round(score * 100) / 100, passed: correct >= 2 };
}
