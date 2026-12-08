"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import MapEmbed from "@/components/MapEmbed";
import MatchCard, { type MatchView } from "@/components/MatchCard";
import Timeline from "@/components/Timeline";
import { toast } from "@/components/Toast";

interface Item {
  id: string; kind: string; title: string; description: string; category: string;
  colors: string[]; brand?: string; location: { label: string };
  lostOrFoundAt: string; status: string;
  photos: Array<{ url: string }>;
}

export const dynamic = "force-dynamic";

export default function ItemPage({ params }: { params: { id: string } }) {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <ItemInner id={params.id} />
    </Suspense>
  );
}

function ItemInner({ id }: { id: string }) {
  const search = useSearchParams();
  const router = useRouter();
  const [item, setItem] = useState<Item | null>(null);
  const [matches, setMatches] = useState<MatchView[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Single request: item + ranked matches (see app/api/items/[id]/route.ts).
      const res = await fetch(`/api/items/${id}?kind=${search.get("kind") ?? "lost"}`);
      if (!res.ok) { setItem(null); setMatches([]); return; }
      const d = (await res.json()) as { item: Item; matches: MatchView[] };
      setItem(d.item);
      setMatches(d.matches);
    } catch {
      setItem(null);
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, [id, search]);

  useEffect(() => { void load(); }, [load]);

  async function claim(m: MatchView) {
    const lostId = m.match ? m.match.lostId : (m.lostId ?? item?.id ?? "");
    const foundId = m.match ? m.match.foundId : (m.foundId ?? item?.id ?? "");
    const res = await fetch("/api/claims", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lostId, foundId, matchId: m.match ? `${m.match.lostId}:${m.match.foundId}` : "", claimant: "you@campus.edu" }),
    });
    const claim = await res.json();
    if (!res.ok) { toast(claim.error ?? "claim failed", "err"); return; }
    toast("Claim opened — answer the ownership quiz");
    router.push(`/verify/${claim.id}`);
  }

  if (loading) return <p>Loading…</p>;
  if (!item) return <p>Item not found. <Link href="/browse">Back to browse</Link>.</p>;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <article className="grid content-start gap-4 rounded-xl bg-white p-6 shadow-card">
        {item.photos[0] && (
          <Image src={item.photos[0].url} alt={item.title} width={800} height={400} className="h-64 w-full rounded-lg object-cover" />
        )}
        <div>
          <span className="rounded-full bg-trust-50 px-2 py-1 text-xs font-semibold text-trust-700">{item.kind} · {item.category} · {item.status}</span>
          <h1 className="mt-2 font-display text-2xl font-bold">{item.title}</h1>
          <p className="text-ink/70">{item.description}</p>
        </div>
        <dl className="grid gap-1 text-sm">
          <div className="flex gap-2"><dt className="text-ink/70">Location:</dt><dd>{item.location.label}</dd></div>
          <div className="flex gap-2"><dt className="text-ink/70">Date:</dt><dd>{new Date(item.lostOrFoundAt).toLocaleDateString()}</dd></div>
          {item.brand && <div className="flex gap-2"><dt className="text-ink/70">Brand:</dt><dd>{item.brand}</dd></div>}
          {item.colors.length > 0 && <div className="flex gap-2"><dt className="text-ink/70">Colors:</dt><dd>{item.colors.join(", ")}</dd></div>}
        </dl>
        <Timeline stage={item.status === "closed" ? "returned" : item.status === "claimed" ? "verified" : item.status === "matched" ? "matched" : "reported"} />
        <MapEmbed query={item.location.label} compact />
      </article>
      <section className="grid content-start gap-3" aria-label="Candidate matches">
        <h2 className="font-display text-xl font-bold">Matches ({matches.length})</h2>
        {matches.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-ink/70 shadow-card">No candidate matches yet — check back soon.</p>}
        {matches.map((m, i) => <MatchCard key={i} m={m} onClaim={claim} />)}
      </section>
    </div>
  );
}
