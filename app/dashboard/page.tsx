"use client";
import { useEffect, useState } from "react";
import ClaimTable, { type ClaimRow } from "@/components/ClaimTable";

export default function DashboardPage() {
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [notes, setNotes] = useState<Array<{ id: string; message: string; event: string; createdAt: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    // Demo identity: a plain handle label (no authentication in this app).
    const me = "you@campus.edu";
    Promise.all([
      fetch(`/api/claims?claimant=${encodeURIComponent(me)}`).then((r) => { if (!r.ok) throw new Error("claims"); return r.json(); }).then(setClaims),
      fetch(`/api/notifications?to=${encodeURIComponent(me)}`).then((r) => { if (!r.ok) throw new Error("notifications"); return r.json(); }).then(setNotes),
    ]).catch(() => setError("Couldn't load your dashboard. Check your connection and retry."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="grid gap-6">
      <h1 className="font-display text-2xl font-bold">My dashboard</h1>
      {loading && <p className="text-sm text-ink/70">Loading…</p>}
      {error && <p role="alert" className="rounded-2xl bg-white p-4 text-sm text-brick shadow-card">{error}</p>}
      {!loading && !error && (
        <>
          <section className="grid gap-3">
            <h2 className="font-display text-xl font-bold">My reports</h2>
            <p className="text-sm text-ink/70">Your filed reports appear in <a href="/browse">browse</a>. Claim progress is below.</p>
          </section>
          <section className="grid gap-3">
            <h2 className="font-display text-xl font-bold">My claims</h2>
            <ClaimTable claims={claims} />
          </section>
          <section className="grid gap-3">
            <h2 className="font-display text-xl font-bold">Notifications</h2>
            {notes.length === 0 ? (
              <p className="rounded-2xl bg-white p-4 text-sm text-ink/70 shadow-card">No notifications yet.</p>
            ) : (
              <ul className="grid gap-2">
                {notes.map((n) => (
                  <li key={n.id} className="rounded-2xl bg-white p-3 text-sm shadow-card">
                    <span className="rounded-full bg-trust-50 px-2 py-0.5 text-xs text-trust-700">{n.event}</span>
                    <p className="mt-1">{n.message}</p>
                    <p className="text-xs text-ink/70">{new Date(n.createdAt).toLocaleString()}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
