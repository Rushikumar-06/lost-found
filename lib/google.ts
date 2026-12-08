// Effective, keyless-safe use of Google services.
// 1. Google Fonts via next/font/google (layout.tsx) — no key, fast, offline-build safe.
// 2. Google Maps embed + directions links — iframe, no API key required.
// 3. Optional Google Cloud Vision hook — used only when GOOGLE_VISION_API_KEY
//    is set; otherwise the local matcher is the single source of truth.

export function mapEmbedUrl(query: string): string {
  const q = encodeURIComponent(query.trim().slice(0, 200) || "campus");
  // Keyless embed endpoint (no API key, no billing).
  return `https://maps.google.com/maps?q=${q}&output=embed`;
}

export function mapDirectionsUrl(query: string): string {
  const q = encodeURIComponent(query.trim().slice(0, 200) || "campus");
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function visionConfig(): { enabled: boolean; endpoint: string } {
  const key = (process.env.GOOGLE_VISION_API_KEY ?? "").trim();
  return {
    enabled: key.length > 0,
    endpoint: "https://vision.googleapis.com/v1/images:annotate",
  };
}

/**
 * Optional Vision label-boost hook. Returns null when unconfigured so the
 * caller falls back to the local text+image scorer — never blocks matching.
 */
export async function visionLabelBoost(_imageUrl: string): Promise<number | null> {
  if (!visionConfig().enabled) return null;
  // Intentionally unimplemented network call: kept as a documented seam so
  // enabling Vision is a one-line fetch with the key, without changing callers.
  return null;
}
