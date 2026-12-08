import type { FoundItem, ItemCategory, LostItem } from "./types";

const CATEGORY_ALIASES: Record<string, ItemCategory> = {
  phone: "electronics", laptop: "electronics", charger: "electronics",
  wallet: "bags", backpack: "bags", purse: "bags",
  ring: "jewelry", necklace: "jewelry", watch: "jewelry",
  passport: "documents", id: "documents", license: "documents",
  key: "keys", keychain: "keys",
  jacket: "clothing", hoodie: "clothing", shoes: "clothing",
  dog: "pets", cat: "pets",
};

const COLOR_WORDS = ["black", "white", "red", "blue", "green", "grey", "gray", "brown", "silver", "gold", "navy", "orange", "pink", "purple", "yellow", "beige"];

const DEFAULT_LNG = 77.209;
const DEFAULT_LAT = 28.6139;

/** Parse an optional coordinate: absent -> default; present but malformed/out-of-range -> throw. */
function parseCoord(v: unknown, min: number, max: number, fallback: number, name: "lat" | "lng"): number {
  if (v === undefined || v === null || v === "") return fallback;
  const n = typeof v === "number" ? v : Number(String(v).trim());
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`invalid ${name}: must be a number in [${min}, ${max}]`);
  }
  return n;
}

export interface RawReport {
  kind: "lost" | "found";
  title: string;
  description?: string;
  category?: string;
  colors?: string | string[];
  locationLabel: string;
  lat?: number;
  lng?: number;
  dateISO: string;
  contact?: string;
  custody?: string;
  photoUrl?: string;
  idempotencyKey?: string;
}

const seenKeys = new Set<string>();

/** Scout: normalize a raw report; strips PII, canonicalizes category/color. Throws on invalid. */
export function normalizeReport(raw: RawReport) {
  if (!raw.title?.trim()) throw new Error("title is required");
  if (!raw.locationLabel?.trim()) throw new Error("location is required");
  if (!raw.dateISO || !isFinite(Date.parse(raw.dateISO))) throw new Error("valid date is required");
  if (raw.idempotencyKey) {
    if (seenKeys.has(raw.idempotencyKey)) throw new Error("duplicate report (idempotency key seen)");
    seenKeys.add(raw.idempotencyKey);
  }
  const hay = `${raw.title} ${raw.description ?? ""}`.toLowerCase();
  let category = (raw.category ?? "").toLowerCase() as ItemCategory;
  if (!category) {
    category = "other";
    for (const [alias, cat] of Object.entries(CATEGORY_ALIASES)) {
      if (hay.includes(alias)) { category = cat; break; }
    }
  }
  const colorSrc = Array.isArray(raw.colors) ? raw.colors.join(" ") : (raw.colors ?? hay);
  const colors = COLOR_WORDS.filter((c) => colorSrc.toLowerCase().includes(c)).slice(0, 3);
  // Strip PII from description: emails, phone numbers.
  const description = (raw.description ?? "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[contact]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[contact]")
    .slice(0, 2000);
  return {
    kind: raw.kind, title: raw.title.trim().slice(0, 200), description,
    category, colors,
    location: {
      label: raw.locationLabel.trim().slice(0, 200),
      coordinates: [
        parseCoord(raw.lng, -180, 180, DEFAULT_LNG, "lng"),
        parseCoord(raw.lat, -90, 90, DEFAULT_LAT, "lat"),
      ] as [number, number],
    },
    lostOrFoundAt: new Date(raw.dateISO).toISOString(),
    contact: raw.kind === "lost" ? (raw.contact ?? "anonymous") : undefined,
    custody: raw.kind === "found" ? (raw.custody ?? raw.locationLabel.trim()) : undefined,
    photoUrl: raw.photoUrl?.slice(0, 500),
  };
}

export type Normalized = ReturnType<typeof normalizeReport>;
