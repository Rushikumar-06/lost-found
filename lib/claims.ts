import type { ClaimRecord } from "./store";

export type ClaimAction = "approve" | "reject" | "handover";

export interface Transition {
  ok: boolean;
  status: number;
  error?: string;
}

// Terminal states: handed_over and rejected accept no further transitions.
const TERMINAL = new Set(["handed_over", "rejected"]);

/** Pure claim state machine: pending -> verified (quiz) -> approved (staff) -> handed_over. */
export function transitionClaim(
  claim: Pick<ClaimRecord, "status">,
  action: ClaimAction,
): Transition {
  if (TERMINAL.has(claim.status)) {
    return { ok: false, status: 409, error: `${claim.status} is terminal` };
  }
  if (action === "approve") {
    if (claim.status !== "verified") {
      return { ok: false, status: 409, error: "approve requires a passed quiz (verified status)" };
    }
    return { ok: true, status: 200 };
  }
  if (action === "reject") {
    if (claim.status !== "pending" && claim.status !== "verified") {
      return { ok: false, status: 409, error: `cannot reject from ${claim.status}` };
    }
    return { ok: true, status: 200 };
  }
  if (action === "handover") {
    if (claim.status !== "approved") {
      return { ok: false, status: 409, error: "handover requires approved status" };
    }
    return { ok: true, status: 200 };
  }
  return { ok: false, status: 400, error: "unknown action" };
}

/** A live (pending/verified) claim for the same triple blocks a fresh claim (lockout bypass). */
export function findLiveClaim(
  claims: (Pick<ClaimRecord, "id" | "lostId" | "foundId" | "claimant" | "status"> & { quizSeed?: string })[],
  triple: { lostId: string; foundId: string | null; claimant: string },
): (typeof claims)[number] | undefined {
  return claims.find(
    (c) =>
      (c.status === "pending" || c.status === "verified") &&
      c.lostId === triple.lostId &&
      (c.foundId ?? null) === (triple.foundId ?? null) &&
      c.claimant === triple.claimant,
  );
}
