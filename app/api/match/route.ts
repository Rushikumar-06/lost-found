import { NextRequest, NextResponse } from "next/server";
import { listFound, listLost } from "@/lib/store";
import { rankMatches, rankMatchesForFound } from "@/lib/matching";

// GET /api/match?itemId=<lostId|foundId> -> ranked candidates
export async function GET(req: NextRequest) {
  const itemId = new URL(req.url).searchParams.get("itemId") ?? "";
  const lost = await listLost();
  const found = await listFound();
  const asLost = lost.find((l) => l.id === itemId);
  if (asLost) {
    const ranked = rankMatches(asLost, found);
    return NextResponse.json(ranked.map((m) => ({ foundId: m.foundId, score: m.confidence, tier: m.tier, reasons: m.explanation.reasons, match: m })));
  }
  const asFound = found.find((f) => f.id === itemId);
  if (asFound) {
    const ranked = rankMatchesForFound(asFound, lost);
    return NextResponse.json(ranked.map((m) => ({ lostId: m.lostId, score: m.confidence, tier: m.tier, reasons: m.explanation.reasons, match: m })));
  }
  return NextResponse.json({ error: "unknown itemId" }, { status: 404 });
}

// POST /api/match { lostId } -> rematch, same shape
export async function POST(req: NextRequest) {
  try {
    const { lostId } = (await req.json()) as { lostId?: string };
    if (!lostId || typeof lostId !== "string") {
      return NextResponse.json({ error: "lostId required" }, { status: 400 });
    }
    const lost = await listLost();
    const found = await listFound();
    const target = lost.find((l) => l.id === lostId);
    if (!target) return NextResponse.json({ error: "unknown lostId" }, { status: 404 });
    const ranked = rankMatches(target, found);
    return NextResponse.json(ranked.map((m) => ({ foundId: m.foundId, score: m.confidence, tier: m.tier, reasons: m.explanation.reasons, match: m })));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
