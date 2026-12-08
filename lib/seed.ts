import type { FoundItem, LostItem } from "./types";
import { stableAhash } from "../src/matching";
import defs from "./seed-data.json";
import { createFound, createLost, listFound, listLost } from "./store";

// Single source of truth for seed rows; scripts/seed.mjs reads the same file.
type Def = [string, string, string, string, string[], string, number, number];
const CAMPUS = defs.campus as Array<[string, [number, number]]>;
const lostDefs = defs.lostDefs as Array<Def>;
const foundDefs = defs.foundDefs as Array<Def>;

const pic = (seed: string) => `https://picsum.photos/seed/${seed}/600/400`;

function iso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString();
}

export function seedItems(): { lost: LostItem[]; found: FoundItem[] } {
  const mk = (kind: "lost" | "found", d: Def): LostItem | FoundItem => {
    const [id, title, category, description, colors, brand, ago, loc] = d;
    const [label, coords] = CAMPUS[loc % CAMPUS.length]!;
    const base = {
      id, title, description, category: category as LostItem["category"],
      colors, brand: brand || undefined, lostOrFoundAt: iso(ago),
      location: { label, coordinates: coords }, photos: [{ url: pic(id), ahash: stableAhash(id), colorHist: [] as number[] }],
      status: "open" as const, createdAt: iso(ago),
    };
    return kind === "lost"
      ? { ...base, kind, ownerId: "seed", contact: "seed@campus.edu" }
      : { ...base, kind, ownerId: "seed", custody: `${label} desk` };
  };
  return {
    lost: lostDefs.map((d) => mk("lost", d) as LostItem),
    found: foundDefs.map((d) => mk("found", d) as FoundItem),
  };
}

/** Idempotent: inserts seed rows only into empty collections. Returns what it seeded. */
export async function ensureSeed(): Promise<{ seeded: string[] }> {
  const seeded: string[] = [];
  const { lost, found } = seedItems();
  if ((await listLost()).length === 0) {
    for (const item of lost) await createLost(item);
    seeded.push("lost");
  }
  if ((await listFound()).length === 0) {
    for (const item of found) await createFound(item);
    seeded.push("found");
  }
  return { seeded };
}
