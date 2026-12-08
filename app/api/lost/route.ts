import { NextRequest, NextResponse } from "next/server";
import { normalizeReport } from "@/lib/agents";
import { createLost, listLost, newId, publicItem } from "@/lib/store";
import { notify } from "@/lib/notify";
import { clientKey, rateLimit } from "@/lib/rate";
import { validateReportBody } from "@/lib/validate";
import { randomAhash } from "@/lib/matching";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").toLowerCase().slice(0, 200);
  const category = searchParams.get("category") ?? "";
  const status = searchParams.get("status") ?? "";
  const where = (searchParams.get("where") ?? "").toLowerCase().slice(0, 200);
  let items = await listLost();
  if (q) items = items.filter((i) => `${i.title} ${i.description}`.toLowerCase().includes(q));
  if (category) items = items.filter((i) => i.category === category);
  if (status) items = items.filter((i) => i.status === status);
  if (where) items = items.filter((i) => i.location.label.toLowerCase().includes(where));
  // Contact handles and owner ids are staff-only; the public list carries the rest.
  return NextResponse.json(items.map((i) => publicItem(i)));
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "POST /api/lost"), 30);
  if (!rl.ok) return NextResponse.json({ error: "rate limited, try again shortly" }, { status: 429 });
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const v = validateReportBody(body);
    const n = normalizeReport({ ...v, kind: "lost", locationLabel: v.locationLabel } as Parameters<typeof normalizeReport>[0]);
    const now = new Date().toISOString();
    const item = await createLost({
      id: newId("lost"), ownerId: v.ownerId,
      title: n.title, description: n.description, category: n.category,
      colors: n.colors, brand: v.brand ?? undefined,
      lostOrFoundAt: n.lostOrFoundAt, location: n.location,
      photos: n.photoUrl ? [{ url: n.photoUrl, ahash: randomAhash(), colorHist: [] }] : [],
      status: "open", createdAt: now, kind: "lost", contact: n.contact ?? "anonymous",
    });
    await notify(item.ownerId, "report_received", `Lost report filed: ${item.title}`, item.id);
    return NextResponse.json(item, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
