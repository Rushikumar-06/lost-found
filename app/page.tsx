import Link from "next/link";
import { ArrowRight, ClipboardList, Handshake, PackageSearch, ScanSearch, ShieldCheck } from "lucide-react";
import { listFound, listLost } from "@/lib/store";

export const dynamic = "force-dynamic";

const STEPS = [
  { icon: ClipboardList, title: "Report", text: "File a lost or found report with a photo, location, and date — under a minute." },
  { icon: ScanSearch, title: "Match", text: "Scout normalizes each report; Matcher scores every lost–found pair and explains why." },
  { icon: ShieldCheck, title: "Verify", text: "Claimants answer a 3-question ownership quiz. Two correct to pass, lockout after two fails." },
  { icon: Handshake, title: "Return", text: "The desk approves verified claims, hands the item over, and the case closes." },
];

export default async function Home() {
  const [lost, found] = await Promise.all([listLost(), listFound()]);
  const recent = [...found].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 5);

  return (
    <div className="grid gap-12">
      <section className="grid gap-8 md:grid-cols-[1.4fr_1fr] md:items-end">
        <div className="grid content-start gap-4">
          <p className="text-sm font-semibold text-trust-600">Campus lost &amp; found, with receipts</p>
          <h1 className="font-display text-3xl font-bold leading-tight md:text-[2.75rem] md:leading-[1.1]">
            Lost something? Found something? Close the loop.
          </h1>
          <p className="max-w-xl text-ink/70">
            Every report is scored against every other one on text, photo, time, and location —
            then a short ownership quiz keeps handovers honest.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/report-lost" className="min-h-[44px] rounded-xl bg-trust-600 px-5 py-3 font-semibold text-white">Report lost</Link>
            <Link href="/browse" className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-ink/15 px-5 py-3 font-semibold text-ink">
              Browse found items <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-ink/10 bg-ink/10" aria-label="Current totals">
          {[[String(lost.length), "lost"], [String(found.length), "found"], ["2/3", "quiz to claim"]].map(([v, l]) => (
            <div key={l} className="grid content-center gap-1 bg-white px-4 py-5 text-center">
              <dd className="font-display text-2xl font-bold text-trust-600">{v}</dd>
              <dt className="text-xs text-ink/70">{l}</dt>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid gap-3 rounded-xl bg-white p-5 shadow-card" aria-label="Search items">
        <form action="/browse" method="GET" className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" role="search">
          <input name="q" placeholder="What did you lose? (e.g. blue iPhone)" aria-label="Search items" className="min-h-[44px] flex-1 rounded-lg border border-ink/15 px-3 text-ink" />
          <input name="where" placeholder="Where? (e.g. Library)" aria-label="Search location" className="min-h-[44px] flex-1 rounded-lg border border-ink/15 px-3 text-ink" />
          <button className="min-h-[44px] rounded-lg bg-ink px-5 font-semibold text-white">Search</button>
        </form>
      </section>

      <section className="grid gap-2">
        <h2 className="font-display text-xl font-bold">How it works</h2>
        <ol className="divide-y divide-ink/10 border-y border-ink/10">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex items-start gap-4 py-4">
              <span className="font-display text-sm font-bold text-trust-600" aria-hidden="true">0{i + 1}</span>
              <span className="mt-0.5 text-ink/70" aria-hidden="true"><Icon size={18} /></span>
              <div>
                <p className="font-bold">{title}</p>
                <p className="text-sm text-ink/70">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Recently found</h2>
          <Link href="/browse" className="inline-flex items-center gap-1 text-sm font-semibold">
            Browse all <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="grid justify-items-center gap-2 rounded-xl bg-white p-10 text-center shadow-card">
            <PackageSearch size={32} className="text-ink/30" aria-hidden="true" />
            <p className="font-semibold">Nothing found yet</p>
            <p className="text-sm text-ink/70">Be the first to <Link href="/report-found">report a found item</Link>.</p>
          </div>
        ) : (
          <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {recent.map((f) => (
              <li key={f.id}>
                <Link href={`/items/${f.id}?kind=found`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-trust-50">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-ink">{f.title}</p>
                    <p className="text-sm text-ink/70">{f.location.label} · {new Date(f.lostOrFoundAt).toLocaleDateString()}</p>
                  </div>
                  <ArrowRight size={16} className="shrink-0 text-ink/40" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
