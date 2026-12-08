import { NextRequest, NextResponse } from "next/server";
import { listClaims, listFound, listLost, newId, upsertClaim, type ClaimRecord } from "@/lib/store";
import { notify } from "@/lib/notify";
import { newQuizSeed } from "@/lib/quiz";
import { clientKey, rateLimit } from "@/lib/rate";
import { findLiveClaim, transitionClaim, type ClaimAction } from "@/lib/claims";
import { cleanOptionalStr } from "@/lib/validate";

// quizSeed never leaves the server: it only randomizes question order.
function safe<T extends { quizSeed?: string }>(c: T): Omit<T, "quizSeed"> {
  const { quizSeed: _seed, ...rest } = c;
  void _seed;
  return rest;
}

// Claim state machine: pending -> verified (quiz pass) -> approved -> handed_over.
// No authentication by design: claimant handles are plain labels, and the demo
// admin desk approves handovers in person after the ownership quiz passes.
export async function GET(req: NextRequest) {
  const claimant = new URL(req.url).searchParams.get("claimant") ?? "";
  const all = (await listClaims()).map(safe);
  if (claimant) return NextResponse.json(all.filter((c) => c.claimant === claimant));
  return NextResponse.json(all);
}

export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "POST /api/claims"), 10);
  if (!rl.ok) return NextResponse.json({ error: "rate limited, try again shortly" }, { status: 429 });
  try {
    const body = (await req.json()) as { lostId?: string; foundId?: string; claimant?: string; matchId?: string };
    if (!body.lostId || typeof body.lostId !== "string" || body.lostId.length > 120) {
      return NextResponse.json({ error: "lostId required" }, { status: 400 });
    }
    if (body.foundId !== undefined && body.foundId !== null && (typeof body.foundId !== "string" || body.foundId.length > 120)) {
      return NextResponse.json({ error: "invalid foundId" }, { status: 400 });
    }
    // Validate referenced items exist: typo ids fail fast instead of 201-then-permanent-404.
    const lostIds = new Set((await listLost()).map((l) => l.id));
    if (!lostIds.has(body.lostId)) {
      return NextResponse.json({ error: "unknown lostId" }, { status: 404 });
    }
    if (body.foundId) {
      const foundIds = new Set((await listFound()).map((f) => f.id));
      if (!foundIds.has(body.foundId)) {
        return NextResponse.json({ error: "unknown foundId" }, { status: 404 });
      }
    }
    const claimant = cleanOptionalStr(body.claimant, 120) ?? "anon";
    // One live claim per triple: re-claiming returns the existing claim, so the
    // per-claim attempt counter (lockout) cannot be reset with a fresh claim id.
    const live = findLiveClaim(await listClaims(), {
      lostId: body.lostId,
      foundId: body.foundId ?? null,
      claimant,
    });
    if (live) return NextResponse.json({ ...safe(live), deduped: true });
    const now = new Date().toISOString();
    const claim: ClaimRecord = {
      id: newId("claim"), matchId: body.matchId ?? "", verificationId: "",
      claimantId: claimant, lostId: body.lostId,
      foundId: body.foundId ?? null, claimant,
      quizScore: null, attempts: 0, status: "pending", createdAt: now,
      quizSeed: newQuizSeed(),
    };
    await upsertClaim(claim);
    await notify(claim.claimant, "claim_update", `Claim ${claim.id} opened (pending verification)`, claim.id);
    return NextResponse.json(safe(claim), { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { claimId?: string; action?: ClaimAction };
    const claims = await listClaims();
    const claim = claims.find((c) => c.id === body.claimId);
    if (!claim) return NextResponse.json({ error: "unknown claim" }, { status: 404 });
    if (body.action !== "approve" && body.action !== "reject" && body.action !== "handover") {
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
    }
    const t = transitionClaim(claim, body.action);
    if (!t.ok) return NextResponse.json({ error: t.error }, { status: t.status });
    if (body.action === "approve") {
      claim.status = "approved";
      await notify(claim.claimant, "approved", `Claim ${claim.id} approved — arrange handover`, claim.id);
    } else if (body.action === "reject") {
      claim.status = "rejected";
      await notify(claim.claimant, "claim_update", `Claim ${claim.id} rejected`, claim.id);
    } else {
      claim.status = "handed_over";
      await notify(claim.claimant, "returned", `Item handed over for claim ${claim.id}. Case closed.`, claim.id);
    }
    await upsertClaim(claim);
    return NextResponse.json(safe(claim));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
