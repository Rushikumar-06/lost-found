import { NextResponse } from "next/server";
import { listClaims, listFound, listLost } from "@/lib/store";

// GET /api/health -> { ok, counts, time }. Public, unauthenticated, cheap.
// Reports store reachability: any read failure returns 503 { ok: false }.
export async function GET() {
  try {
    const [lost, found, claims] = await Promise.all([listLost(), listFound(), listClaims()]);
    return NextResponse.json({
      ok: true,
      time: new Date().toISOString(),
      counts: { lost: lost.length, found: found.length, claims: claims.length },
    });
  } catch {
    return NextResponse.json({ ok: false, error: "store unreachable" }, { status: 503 });
  }
}
