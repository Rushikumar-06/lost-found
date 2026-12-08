// Shared input validation: strict, dependency-free, fast.
// Every API route and form uses these so bad input fails closed with 400.

const MAX = {
  title: 200,
  description: 2000,
  label: 200,
  brand: 80,
  contact: 120,
  id: 120,
} as const;

export function isHttpUrl(v: unknown, maxLen = 500): v is string {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (s.length === 0 || s.length > maxLen) return false;
  // Fail closed: only http/https. Rejects javascript:, data:, ftp:, etc.
  if (!/^https?:\/\//i.test(s)) return false;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function cleanStr(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

export function cleanOptionalStr(v: unknown, max: number): string | undefined {
  const s = cleanStr(v, max);
  return s.length > 0 ? s : undefined;
}

export function isValidDateISO(v: unknown): v is string {
  if (typeof v !== "string" || v.length === 0 || v.length > 40) return false;
  const t = Date.parse(v);
  if (!isFinite(t)) return false;
  // Reject absurd dates (before 2000 or more than 1 day in the future).
  if (t < Date.parse("2000-01-01")) return false;
  if (t > Date.now() + 86_400_000) return false;
  return true;
}

export interface ReportPayload {
  title: string;
  description: string;
  category?: string;
  brand?: string;
  colors: string;
  locationLabel: string;
  dateISO: string;
  contact?: string;
  custody?: string;
  photoUrl?: string;
  ownerId: string;
}

/** Validate + sanitize a lost/found POST body. Throws with a user-safe message. */
export function validateReportBody(body: Record<string, unknown>): ReportPayload {
  const title = cleanStr(body.title, MAX.title);
  if (title.length < 3) throw new Error("title is required (min 3 chars)");
  const locationLabel = cleanStr(body.location ?? body.locationLabel, MAX.label);
  if (locationLabel.length < 2) throw new Error("location is required");
  const dateISO = typeof body.dateISO === "string" ? body.dateISO : (body.date as string);
  if (!isValidDateISO(dateISO)) throw new Error("valid date is required");
  const description = cleanStr(body.description, MAX.description);
  const brand = cleanOptionalStr(body.brand, MAX.brand);
  const colors = cleanStr(body.colors, MAX.brand);
  const category = cleanOptionalStr(body.category, 40);
  const contact = cleanOptionalStr(body.contact, MAX.contact);
  const custody = cleanOptionalStr(body.custody, MAX.contact);
  const ownerId = cleanStr(body.ownerId, MAX.id) || "anon";
  let photoUrl: string | undefined;
  if (body.photoUrl !== undefined && body.photoUrl !== null && String(body.photoUrl).trim() !== "") {
    if (!isHttpUrl(body.photoUrl)) throw new Error("photoUrl must be an http(s) URL");
    photoUrl = String(body.photoUrl).trim().slice(0, 500);
  }
  return { title, description, category, brand, colors, locationLabel, dateISO, contact, custody, photoUrl, ownerId };
}

export { MAX };
