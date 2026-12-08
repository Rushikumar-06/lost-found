// Matching algorithm: text (TF-IDF/cosine + category bonus) +
// image (aHash + color histogram, client-side heuristic) +
// time/location proximity -> confidence + explanations + tiers.
import type {
  FoundItem, ItemPhoto, LostItem, Match, MatchExplanation, ThresholdTier,
} from "./types.js";

// --- text ---

const STOP = new Set(
  "a,an,the,and,or,of,in,on,at,with,my,lost,found,item,very,really,please".split(","),
);

export function tokens(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((t) => t && !STOP.has(t));
}

function tf(text: string): Map<string, number> {
  const ts = tokens(text);
  const m = new Map<string, number>();
  for (const t of ts) m.set(t, (m.get(t) ?? 0) + 1);
  for (const [k, v] of m) m.set(k, v / Math.max(1, ts.length));
  return m;
}

/** Cosine similarity of TF vectors over title+description+brand+colors. */
export function textSimilarity(a: LostItem | FoundItem, b: LostItem | FoundItem): { score: number; shared: string[] } {
  const ta = tf([a.title, a.description, a.brand ?? "", ...a.colors].join(" "));
  const tb = tf([b.title, b.description, b.brand ?? "", ...b.colors].join(" "));
  let dot = 0; let na = 0; let nb = 0;
  const shared: string[] = [];
  for (const [k, v] of ta) {
    na += v * v;
    const w = tb.get(k);
    if (w !== undefined) { dot += v * w; shared.push(k); }
  }
  for (const v of tb.values()) nb += v * v;
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return { score: denom === 0 ? 0 : dot / denom, shared: shared.slice(0, 5) };
}

/** +0.15 same category, +0.05 same brand, capped by caller. */
export function categoryBonus(a: LostItem | FoundItem, b: LostItem | FoundItem): number {
  let bonus = 0;
  if (a.category === b.category) bonus += 0.15;
  if (a.brand && b.brand && a.brand.toLowerCase() === b.brand.toLowerCase()) bonus += 0.05;
  const ca = new Set(a.colors.map((c) => c.toLowerCase()));
  if (b.colors.some((c) => ca.has(c.toLowerCase()))) bonus += 0.05;
  return Math.min(bonus, 0.2);
}

// --- image (client-side heuristic; never identity proof) ---

function hammingHex(h1: string, h2: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(h1.length, h2.length); i++) {
    let x = parseInt(h1[i]!, 16) ^ parseInt(h2[i]!, 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d + Math.abs(h1.length - h2.length) * 4;
}

function histSim(h1: number[], h2: number[]): number {
  const n = Math.min(h1.length, h2.length);
  if (n === 0) return 0;
  let inter = 0;
  for (let i = 0; i < n; i++) inter += Math.min(h1[i]!, h2[i]!);
  return Math.min(1, inter);
}

/** Best-pair score across photo sets: 0.6 * aHash + 0.4 * histogram. Null when no photos. */
export function imageSimilarity(a: ItemPhoto[], b: ItemPhoto[]): number | null {
  if (a.length === 0 || b.length === 0) return null;
  let best = 0;
  let compared = 0;
  for (const pa of a) for (const pb of b) {
    // Reject placeholder / malformed hashes: unhashable pairs carry no signal.
    if (!AHASH.test(pa.ahash ?? "") || !AHASH.test(pb.ahash ?? "")) continue;
    compared++;
    // shortcut: 64-bit aHash; beyond ~10 bits apart images are unrelated.
    const ah = 1 - Math.min(1, hammingHex(pa.ahash, pb.ahash) / 10);
    const s = 0.6 * ah + 0.4 * histSim(pa.colorHist, pb.colorHist);
    if (s > best) best = s;
  }
  return compared === 0 ? null : best;
}

// --- time / location ---

export function timeScore(lostAt: string, foundAt: string): number {
  const days = Math.abs(Date.parse(foundAt) - Date.parse(lostAt)) / 86_400_000;
  if (!isFinite(days)) return 0;
  // Found after loss, same week, scores best; decays to 0 by ~60 days.
  return Math.max(0, 1 - days / 60);
}

const AHASH = /^[0-9a-f]{16}$/i;

function fnv32(s: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Deterministic 16-hex placeholder derived from an id (well-formed, distinct per id). */
export function stableAhash(seed: string): string {
  return fnv32(seed, 2166136261).toString(16).padStart(8, "0") + fnv32(seed, 424242).toString(16).padStart(8, "0");
}

/** Random 16-hex hash for uploads with no client-computed hash (unknown, never equal). */
export function randomAhash(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 16);
  return Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371; const dLa = ((b[1] - a[1]) * Math.PI) / 180;
  const dLo = ((b[0] - a[0]) * Math.PI) / 180;
  const s = Math.sin(dLa / 2) ** 2 +
    Math.cos((a[1] * Math.PI) / 180) * Math.cos((b[1] * Math.PI) / 180) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function locationScore(a: LostItem | FoundItem, b: LostItem | FoundItem): number {
  // Fail closed on malformed coordinates: no signal, never NaN.
  for (const c of [...a.location.coordinates, ...b.location.coordinates]) {
    if (!Number.isFinite(c)) return 0;
  }
  const km = haversineKm(a.location.coordinates, b.location.coordinates);
  if (!Number.isFinite(km)) return 0;
  if (km <= 1) return 1;
  if (km >= 50) return 0;
  return 1 - (km - 1) / 49;
}

// --- combined ---

export const WEIGHTS = { text: 0.45, image: 0.25, time: 0.15, location: 0.15 } as const;

export function tierFor(confidence: number): ThresholdTier {
  if (confidence >= 0.8) return "likely";
  if (confidence >= 0.55) return "review";
  if (confidence >= 0.35) return "auto_suggest";
  return "no_match";
}

export function matchItems(lost: LostItem, found: FoundItem, matchId: string): Match {
  const { score: text, shared } = textSimilarity(lost, found);
  const bonus = categoryBonus(lost, found);
  const textPart = Math.min(1, text + bonus);
  const image = imageSimilarity(lost.photos, found.photos);
  const time = timeScore(lost.lostOrFoundAt, found.lostOrFoundAt);
  const location = locationScore(lost, found);
  const raw =
    WEIGHTS.text * textPart +
    WEIGHTS.image * (image ?? textPart) + // no photos: fall back to text signal
    WEIGHTS.time * time +
    WEIGHTS.location * location;
  // Never propagate NaN into a confidence score.
  const confidence = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;

  const reasons: string[] = [];
  if (shared.length > 0) reasons.push(`descriptions share: ${shared.join(", ")}`);
  if (lost.category === found.category) reasons.push(`same category (${lost.category})`);
  if (image !== null) reasons.push(image >= 0.7 ? "photos look very similar" : image >= 0.4 ? "photos look somewhat similar" : "photos look different");
  else reasons.push("no photos to compare");
  reasons.push(time >= 0.7 ? "dates are close together" : time >= 0.3 ? "dates are plausibly close" : "dates are far apart");
  reasons.push(location >= 0.7 ? `locations are close (${lost.location.label} ~ ${found.location.label})` : "locations are far apart");

  const explanation: MatchExplanation = {
    textScore: round2(text), categoryBonus: round2(bonus),
    imageScore: image === null ? null : round2(image),
    timeScore: round2(time), locationScore: round2(location), reasons,
  };
  return {
    id: matchId, lostId: lost.id, foundId: found.id,
    confidence: round2(confidence), tier: tierFor(confidence),
    explanation, createdAt: new Date().toISOString(),
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Rank all found items against one lost item; drops no_match tier. */
export function rankMatches(lost: LostItem, foundItems: FoundItem[]): Match[] {
  return foundItems
    .map((f, i) => matchItems(lost, f, `m-${lost.id}-${f.id}-${i}`))
    .filter((m) => m.tier !== "no_match")
    .sort((x, y) => y.confidence - x.confidence);
}

/** Rank all lost items against one found item; drops no_match tier. */
export function rankMatchesForFound(found: FoundItem, lostItems: LostItem[]): Match[] {
  return lostItems
    .map((l, i) => matchItems(l, found, `m-${l.id}-${found.id}-${i}`))
    .filter((m) => m.tier !== "no_match")
    .sort((x, y) => y.confidence - x.confidence);
}
