import { promises as fs } from "fs";
import path from "path";
import { dataDir } from "./store";
import type { FoundItem, LostItem } from "./types";
import { stableAhash } from "../src/matching";
import defs from "./seed-data.json";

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

/** Idempotent: only writes files that are missing or empty. Returns what it seeded. */
export async function ensureSeed(): Promise<{ seeded: string[] }> {
  const seeded: string[] = [];
  const { lost, found } = seedItems();
  for (const [name, rows] of [["lost.json", lost], ["found.json", found]] as const) {
    const p = path.join(dataDir(), name);
    let needs = true;
    try {
      const raw = await fs.readFile(p, "utf8");
      needs = JSON.parse(raw as string).length === 0;
    } catch { needs = true; }
    if (needs) {
      await fs.mkdir(dataDir(), { recursive: true });
      await fs.writeFile(p, JSON.stringify(rows, null, 2), "utf8");
      seeded.push(name);
    }
  }
  for (const name of ["claims.json", "notifications.json"]) {
    const p = path.join(dataDir(), name);
    try { await fs.access(p); } catch {
      await fs.mkdir(dataDir(), { recursive: true });
      await fs.writeFile(p, "[]", "utf8");
      seeded.push(name);
    }
  }
  return { seeded };
}
