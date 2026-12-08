"use client";
import { useEffect, useState } from "react";
import ClaimTable, { type ClaimRow } from "@/components/ClaimTable";

export default function ClaimsPage() {
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    // Demo identity: a plain handle label (no authentication in this app).
    const me = "you@campus.edu";
    fetch(`/api/claims?claimant=${encodeURIComponent(me)}`)
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(setClaims)
      .catch(() => setError("Couldn't load claims. Check your connection and retry."))
      .finally(() => setLoading(false));
  }, []);
  return (
    <div className="grid gap-4">
      <h1 className="font-display text-2xl font-bold">Claims</h1>
      <p className="text-sm text-ink/70">pending → verified (quiz pass) → approved (staff) → handed_over (closed).</p>
      {loading && <p className="text-sm text-ink/70">Loading…</p>}
      {error && <p role="alert" className="rounded-2xl bg-white p-4 text-sm text-brick shadow-card">{error}</p>}
      {!loading && !error && <ClaimTable claims={claims} />}
    </div>
  );
}
