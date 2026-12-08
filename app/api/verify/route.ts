import { NextRequest, NextResponse } from "next/server";
import { listClaims, listFound, listLost, upsertClaim } from "@/lib/store";
import { buildQuiz, buildQuizServer, scoreQuiz } from "@/lib/quiz";
import { notify } from "@/lib/notify";
import { clientKey, rateLimit } from "@/lib/rate";

// POST /api/verify { claimId } -> questions (answers stripped)
// POST /api/verify { claimId, answers: number[] } -> { score, passed }
export async function POST(req: NextRequest) {
  const rl = rateLimit(clientKey(req, "POST /api/verify"), 20);
  if (!rl.ok) return NextResponse.json({ error: "rate limited, try again shortly" }, { status: 429 });
  try {
    const body = (await req.json()) as { claimId?: string; answers?: unknown };
    if (!body.claimId) return NextResponse.json({ error: "claimId required" }, { status: 400 });
    const claims = await listClaims();
    const claim = claims.find((c) => c.id === body.claimId);
    if (!claim) return NextResponse.json({ error: "unknown claim" }, { status: 404 });
    // Only a pending claim may fetch questions or submit answers: verified and
    // terminal claims are read-only, so a passed claim cannot be retaken.
    if (claim.status !== "pending") {
      return NextResponse.json({ error: `claim is ${claim.status}`, status: claim.status }, { status: 409 });
    }
    if (claim.attempts >= 2) {
      return NextResponse.json({ error: "locked out after 2 failed attempts", locked: true }, { status: 403 });
    }
    const lost = (await listLost()).find((l) => l.id === claim.lostId);
    const found = (await listFound()).find((f) => f.id === claim.foundId);
    if (!lost || !found) return NextResponse.json({ error: "claim items missing" }, { status: 404 });

    const seed = claim.quizSeed || claim.id;
    const full = buildQuizServer(lost, found, seed);
    if (body.answers === undefined) {
      // Never send correct answers to the client.
      return NextResponse.json({
        claimId: claim.id,
        questions: buildQuiz(lost, found, seed),
        attemptsLeft: 2 - claim.attempts,
      });
    }
    // Strict answer shape: exact-length array of in-range choice indexes.
    if (
      !Array.isArray(body.answers) ||
      body.answers.length !== full.length ||
      body.answers.some((a, i) => !Number.isInteger(a) || (a as number) < 0 || (a as number) >= full[i]!.choices.length)
    ) {
      return NextResponse.json({ error: "answers must match the question choices" }, { status: 400 });
    }
    const { score, passed } = scoreQuiz(full, body.answers as number[]);
    claim.attempts += 1;
    claim.quizScore = score;
    if (passed) {
      claim.status = "verified";
      await notify(claim.claimant, "quiz_passed", `Verification passed for claim ${claim.id}`, claim.id);
    } else if (claim.attempts >= 2) {
      await notify(claim.claimant, "quiz_failed_lockout", `Claim ${claim.id} locked after 2 failed attempts`, claim.id);
    }
    await upsertClaim(claim);
    return NextResponse.json({ score, passed, attemptsLeft: Math.max(0, 2 - claim.attempts), status: claim.status });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
