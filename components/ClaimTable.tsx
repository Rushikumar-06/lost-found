"use client";

export interface ClaimRow {
  id: string;
  lostId: string;
  foundId: string | null;
  claimant: string;
  quizScore: number | null;
  attempts: number;
  status: string;
  createdAt: string;
}

export default function ClaimTable({ claims, admin, onAction }: {
  claims: ClaimRow[];
  admin?: boolean;
  onAction?: (id: string, action: "approve" | "reject" | "handover") => void;
}) {
  if (claims.length === 0) {
    return (
      <div className="grid justify-items-center gap-2 rounded-2xl bg-white p-10 text-center shadow-card">
        <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20" fill="#EEF3FF"/><path d="M18 24l4 4 8-9" stroke="#2B4BD7" strokeWidth="3" fill="none" strokeLinecap="round"/></svg>
        <p className="font-semibold">No claims yet</p>
        <p className="text-sm text-ink/70">When someone claims a matched item, it will show up here.</p>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl bg-white shadow-card">
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b border-ink/10 text-ink/70">
          <th className="p-3">Claim</th><th className="p-3">Lost</th><th className="p-3">Quiz</th><th className="p-3">Status</th>{admin && <th className="p-3">Actions</th>}
        </tr></thead>
        <tbody>
          {claims.map((c) => (
            <tr key={c.id} className="border-b border-ink/5 last:border-0">
              <td className="p-3 font-mono text-xs">{c.id.slice(0, 14)}…</td>
              <td className="p-3"><a href={`/items/${c.lostId}`}>{c.lostId.slice(0, 12)}…</a></td>
              <td className="p-3">{c.quizScore === null ? "—" : `${Math.round(c.quizScore * 100)}% (${c.attempts} try)`}</td>
              <td className="p-3"><span className="rounded-full bg-trust-50 px-2 py-1 text-xs">{c.status}</span></td>
              {admin && (
                <td className="p-3">
                  <span className="flex flex-wrap gap-1">
                    <button onClick={() => onAction?.(c.id, "approve")} className="min-h-[44px] rounded-lg bg-sage px-2 py-1 text-xs font-semibold text-white">Approve</button>
                    <button onClick={() => onAction?.(c.id, "reject")} className="min-h-[44px] rounded-lg bg-brick px-2 py-1 text-xs font-semibold text-white">Reject</button>
                    <button onClick={() => onAction?.(c.id, "handover")} className="min-h-[44px] rounded-lg border border-ink/15 px-2 py-1 text-xs">Hand over</button>
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
