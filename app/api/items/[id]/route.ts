import { NextRequest, NextResponse } from "next/server";
import { listFound, listLost, publicItem } from "@/lib/store";
import { rankMatches, rankMatchesForFound } from "@/lib/matching";

// GET /api/items/[id] -> { item, matches } in one request (public views only).
// Replaces the 3-serial-fetch fan-out (full /api/lost + /api/found + /api/match).
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const [lost, found] = await Promise.all([listLost(), listFound()]);
  const asLost = lost.find((l) => l.id === params.id);
  if (asLost) {
    const ranked = rankMatches(asLost, found);
    return NextResponse.json({
      item: { ...publicItem(asLost), kind: "lost" },
      matches: ranked.map((m) => ({ foundId: m.foundId, score: m.confidence, tier: m.tier, reasons: m.explanation.reasons, match: m })),
    });
  }
  const asFound = found.find((f) => f.id === params.id);
  if (asFound) {
    const ranked = rankMatchesForFound(asFound, lost);
    return NextResponse.json({
      item: { ...publicItem(asFound), kind: "found" },
      matches: ranked.map((m) => ({ lostId: m.lostId, score: m.confidence, tier: m.tier, reasons: m.explanation.reasons, match: m })),
    });
  }
  return NextResponse.json({ error: "unknown item id" }, { status: 404 });
}
