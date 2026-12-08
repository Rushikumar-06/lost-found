"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import QuizDialog from "@/components/QuizDialog";
import { toast } from "@/components/Toast";

export default function VerifyPage({ params }: { params: { matchId: string } }) {
  const router = useRouter();
  const [done, setDone] = useState<{ score: number; passed: boolean; status: string } | null>(null);
  const claimId = params.matchId; // route param is the claim id (see /verify/[matchId])

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <h1 className="font-display text-2xl font-bold">Ownership verification</h1>
      <p className="text-sm text-ink/70">Answer 3 questions about the item. You need at least 2 correct. Correct answers are never shown — after 2 failed attempts a moderator reviews your claim.</p>
      {!done ? (
        <QuizDialog
          claimId={claimId}
          onClose={() => router.push("/dashboard")}
          onDone={(r) => {
            setDone(r);
            if (r.passed) { toast("Verification passed — staff will approve"); router.push("/dashboard"); }
            else toast("Verification failed", "err");
          }}
        />
      ) : (
        <div className="rounded-2xl bg-white p-6 shadow-card" role="status">
          <p className="font-bold">{done.passed ? "Passed" : "Not passed"} — score {Math.round(done.score * 100)}%</p>
          <p className="text-sm text-ink/70">Status: {done.status}. {done.passed ? "Staff approval is next." : "A moderator will route your claim for manual review."}</p>
          <a href="/dashboard" className="mt-2 inline-block rounded-xl bg-trust-600 px-4 py-2 text-white">Go to dashboard</a>
        </div>
      )}
    </div>
  );
}
