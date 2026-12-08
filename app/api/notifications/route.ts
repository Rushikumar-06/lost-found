import { NextRequest, NextResponse } from "next/server";
import { listNotifications } from "@/lib/store";
import { notify } from "@/lib/notify";
import { clientKey, rateLimit } from "@/lib/rate";

// GET /api/notifications?to=<user> -> poll that handle's notifications.
// No authentication by design: handles are plain labels in this demo.
export async function GET(req: NextRequest) {
  const to = new URL(req.url).searchParams.get("to") ?? "";
  if (!to) return NextResponse.json({ error: "to is required" }, { status: 400 });
  const all = (await listNotifications()).filter((n) => n.to === to || n.userId === to);
  return NextResponse.json(all.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
}

// POST creates a notification (rate-limited; messages are plain labels).
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "POST /api/notifications"), 20);
  if (!rl.ok) return NextResponse.json({ error: "rate limited, try again shortly" }, { status: 429 });
  try {
    const body = (await req.json()) as { to?: string; event?: string; message?: string; payload?: unknown };
    if (!body.to || !body.event) return NextResponse.json({ error: "to and event required" }, { status: 400 });
    const n = await notify(body.to, body.event, body.message ?? body.event, "", body.payload ?? {});
    return NextResponse.json(n, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
