"use client";
import { useEffect, useState } from "react";
import ClaimTable, { type ClaimRow } from "@/components/ClaimTable";
import { toast } from "@/components/Toast";
import type { FoundItem, LostItem } from "@/lib/types";

export default function AdminPage() {
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [lost, setLost] = useState(0);
  const [found, setFound] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = () => {
    setLoading(true);
    setError("");
    Promise.all([
      fetch("/api/claims").then((r) => { if (!r.ok) throw new Error("claims"); return r.json(); }).then(setClaims),
      fetch("/api/lost").then((r) => { if (!r.ok) throw new Error("lost"); return r.json(); }).then((d: LostItem[]) => setLost(d.length)),
      fetch("/api/found").then((r) => { if (!r.ok) throw new Error("found"); return r.json(); }).then((d: FoundItem[]) => setFound(d.length)),
    ]).catch(() => setError("Couldn't load admin data. Check your connection and retry."))
      .finally(() => setLoading(false));
  };
  useEffect(refresh, []);

  async function act(id: string, action: "approve" | "reject" | "handover") {
    const res = await fetch("/api/claims", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claimId: id, action }),
    });
    const d = await res.json();
    if (!res.ok) toast(d.error ?? "action failed", "err");
    else toast(`Claim ${action}d`);
    refresh();
  }

  const by: Record<string, number> = {};
  for (const c of claims) by[c.status] = (by[c.status] ?? 0) + 1;
  const returned = by["handed_over"] ?? 0;
  const recovery = claims.length ? Math.round((returned / claims.length) * 100) : 0;

  return (
    <div className="grid gap-6">
      <h1 className="font-display text-2xl font-bold">Admin</h1>
      {loading && <p className="text-sm text-ink/70">Loading…</p>}
      {error && <p role="alert" className="rounded-2xl bg-white p-4 text-sm text-brick shadow-card">{error}</p>}
      {!loading && !error && (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Analytics">
            {[[String(lost), "lost reports"], [String(found), "found items"], [String(claims.length), "claims"], [`${recovery}%`, "recovery rate"]].map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-white p-4 text-center shadow-card">
                <p className="font-display text-2xl font-bold text-trust-600">{v}</p>
                <p className="text-xs text-ink/70">{l}</p>
              </div>
            ))}
          </section>
          <section className="grid gap-3">
            <h2 className="font-display text-xl font-bold">Claim adjudication</h2>
            <p className="text-sm text-ink/70">Approve only after the quiz is passed (verified). Handover closes the case.</p>
            <ClaimTable claims={claims} admin onAction={act} />
          </section>
        </>
      )}
      <section className="grid gap-3">
        <h2 className="font-display text-xl font-bold">Agent activity</h2>
        <ol className="grid gap-2 text-sm">
          {[["Scout", "Normalizes reports: strips PII, canonicalizes category/color, dedupes by idempotency key."], ["Matcher", "Scores every lost–found pair: 0.45 text + 0.25 image + 0.15 time + 0.15 location."], ["Verifier", "3-question ownership quiz from non-public fields; 2/3 to pass, 1 retry, lockout after 2 fails."], ["Notifier", "Append-only local notification log + claim state machine pending → verified → approved → handed_over."]].map(([a, d]) => (
            <li key={a} className="rounded-2xl bg-white p-3 shadow-card"><span className="font-bold text-trust-600">{a}</span> — {d}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
