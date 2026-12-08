"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

interface Item {
  id: string; kind: string; title: string; category: string;
  location: { label: string }; lostOrFoundAt: string; status: string; description: string;
}

export const dynamic = "force-dynamic";

const CATS = ["", "electronics", "jewelry", "documents", "keys", "bags", "clothing", "pets", "other"];

export default function BrowsePage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <BrowseInner />
    </Suspense>
  );
}

function BrowseInner() {
  const params = useSearchParams();
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState(params.get("q") ?? "");
  const [where, setWhere] = useState(params.get("where") ?? "");
  const [cat, setCat] = useState("");

  // All text/category/location filtering is server-side; the client renders only.
  useEffect(() => {
    const ctl = new AbortController();
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (q) qs.set("q", q);
      if (cat) qs.set("category", cat);
      if (where) qs.set("where", where);
      const query = qs.toString() ? `?${qs}` : "";
      Promise.all([
        fetch(`/api/lost${query}`, { signal: ctl.signal }).then((r) => r.json()),
        fetch(`/api/found${query}`, { signal: ctl.signal }).then((r) => r.json()),
      ])
        .then(([l, f]) => setItems([...(l as Item[]), ...(f as Item[])]))
        .catch((e) => { if ((e as Error).name !== "AbortError") setItems([]); });
    }, 200);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q, cat, where]);

  const filtered = items;

  return (
    <div className="grid gap-4">
      <h1 className="font-display text-2xl font-bold">Browse items</h1>
      <div className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-card sm:flex-row" role="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label="Search query" className="min-h-[44px] flex-1 rounded-xl border border-ink/15 px-3" />
        <input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="Location…" aria-label="Filter by location" className="min-h-[44px] flex-1 rounded-xl border border-ink/15 px-3" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by category" className="min-h-[44px] rounded-xl border border-ink/15 px-3">
          {CATS.map((c) => <option key={c} value={c}>{c || "All categories"}</option>)}
        </select>
      </div>
      <p role="status" className="sr-only">{filtered.length} item{filtered.length === 1 ? "" : "s"} found</p>
      {filtered.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-2xl bg-white p-10 text-center shadow-card">
          <p className="font-semibold">No items match</p>
          <p className="text-sm text-ink/70">Try a different search — or file a report.</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((i) => (
            <li key={i.id} className="rounded-2xl bg-white p-4 shadow-card">
              <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${i.kind === "lost" ? "bg-brick/10 text-ink" : "bg-sage/10 text-ink"}`}>{i.kind}</span>
              <p className="mt-1 font-bold"><Link href={`/items/${i.id}?kind=${i.kind}`} className="text-ink">{i.title}</Link></p>
              <p className="text-sm text-ink/70">{i.location.label} · {new Date(i.lostOrFoundAt).toLocaleDateString()}</p>
              <p className="text-xs text-ink/70">{i.category} · {i.status}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
