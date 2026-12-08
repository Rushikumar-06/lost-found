export function MatchMeter({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  const tier = score >= 0.8 ? "Strong" : score >= 0.55 ? "Possible" : score >= 0.35 ? "Weak" : "No match";
  const color = score >= 0.8 ? "bg-sage" : score >= 0.55 ? "bg-match-500" : "bg-ink/30";
  return (
    <div aria-label={`Match confidence ${pct} percent, ${tier}`}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">{pct}%</span>
        <span className="text-ink/70">{tier}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export interface MatchView {
  lostId?: string;
  foundId?: string;
  score: number;
  tier: string;
  reasons: string[];
  match?: { lostId: string; foundId: string };
}

export default function MatchCard({ m, onClaim }: { m: MatchView; onClaim?: (m: MatchView) => void }) {
  const otherId = m.match ? (m.lostId ? m.match.foundId : m.match.lostId) : (m.foundId ?? m.lostId ?? "");
  return (
    <article className="grid gap-3 rounded-2xl bg-white p-4 shadow-card">
      <MatchMeter score={m.score} />
      <div className="flex flex-wrap gap-1">
        {m.reasons.map((r) => (
          <span key={r} className="rounded-full bg-trust-50 px-2 py-1 text-xs text-trust-700">{r}</span>
        ))}
      </div>
      <div className="flex gap-2">
        <a href={`/items/${otherId}`} className="inline-flex min-h-[44px] items-center rounded-xl border border-ink/15 px-3 py-2 text-sm text-ink">View item</a>
        {onClaim && (
          <button onClick={() => onClaim(m)} className="min-h-[44px] rounded-xl bg-trust-600 px-3 py-2 text-sm font-semibold text-white">
            Claim this match
          </button>
        )}
      </div>
    </article>
  );
}
