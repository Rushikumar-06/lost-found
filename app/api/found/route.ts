import { NextRequest, NextResponse } from "next/server";
import { normalizeReport } from "@/lib/agents";
import { createFound, listFound, listLost, newId, publicItem } from "@/lib/store";
import { rankMatchesForFound } from "@/lib/matching";
import { notify } from "@/lib/notify";
import { clientKey, rateLimit } from "@/lib/rate";
import { validateReportBody } from "@/lib/validate";
import { randomAhash } from "@/lib/matching";

function listFilter(searchParams: URLSearchParams) {
  const limit = Number(searchParams.get("limit") ?? "");
  return {
    q: searchParams.get("q") ?? "",
    category: searchParams.get("category") ?? "",
    status: searchParams.get("status") ?? "",
    where: searchParams.get("where") ?? "",
    limit: Number.isFinite(limit) && limit > 0 ? limit : undefined,
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  // All filtering runs in MongoDB (see lib/store.ts); nothing is filtered in JS.
  const items = await listFound(listFilter(searchParams));
  // Custody details and owner ids are staff-only; the public list carries the rest.
  return NextResponse.json(items.map((i) => publicItem(i)));
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "POST /api/found"), 30);
  if (!rl.ok) return NextResponse.json({ error: "rate limited, try again shortly" }, { status: 429 });
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const v = validateReportBody(body);
    const n = normalizeReport({ ...v, kind: "found", locationLabel: v.locationLabel } as Parameters<typeof normalizeReport>[0]);
    const now = new Date().toISOString();
    const item = await createFound({
      id: newId("found"), ownerId: v.ownerId,
      title: n.title, description: n.description, category: n.category,
      colors: n.colors, brand: v.brand ?? undefined,
      lostOrFoundAt: n.lostOrFoundAt, location: n.location,
      photos: n.photoUrl ? [{ url: n.photoUrl, ahash: randomAhash(), colorHist: [] }] : [],
      status: "open", createdAt: now, kind: "found", custody: n.custody ?? n.location.label,
    });
    await notify(item.ownerId, "report_received", `Found report filed: ${item.title}`, item.id);
    // Alignment: the matched lost-reporter hears about strong matches immediately.
    // Matching must never break reporting, so failures here are swallowed.
    try {
      const lostItems = await listLost();
      const top = rankMatchesForFound(item, lostItems)[0];
      const lost = top ? lostItems.find((l) => l.id === top.lostId) : undefined;
      if (top && lost && (top.tier === "likely" || top.tier === "review") && lost.contact !== "anonymous") {
        await notify(lost.contact, "match_found", `Possible match for your "${lost.title}" (${Math.round(top.confidence * 100)}%): ${top.explanation.reasons[0] ?? "similar item found"}`, top.foundId);
      }
    } catch { /* reporting already succeeded */ }
    return NextResponse.json(item, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
