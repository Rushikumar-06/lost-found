import { NextRequest, NextResponse } from "next/server";
import { notify } from "@/lib/notify";
import { clientKey, rateLimit } from "@/lib/rate";

// POST /api/notify { to, event, message?, payload? } -> 201 (rate-limited).
// No authentication by design; handles are plain labels in this demo.
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "POST /api/notify"), 20);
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
