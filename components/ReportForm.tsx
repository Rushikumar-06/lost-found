"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const CATEGORIES = ["electronics", "jewelry", "documents", "keys", "bags", "clothing", "pets", "other"];

function isHttpUrlPreview(v: string): boolean {
  if (!v) return true;
  try {
    const u = new URL(v.trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export default function ReportForm({ kind }: { kind: "lost" | "found" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  const previewValid = isHttpUrlPreview(preview);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (preview && !previewValid) {
      setError("Photo must be an http(s) URL.");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData(e.currentTarget);
      const payload = {
        title: fd.get("title"), description: fd.get("description"),
        category: fd.get("category"), brand: fd.get("brand"),
        colors: String(fd.get("colors") ?? ""),
        locationLabel: fd.get("location"), dateISO: fd.get("date"),
        contact: fd.get("contact"), custody: fd.get("custody"),
        photoUrl: preview.trim() || undefined,
        idempotencyKey: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      };
      const res = await fetch(kind === "lost" ? "/api/lost" : "/api/found", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "submit failed");
      router.push(`/items/${data.id}?kind=${kind}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid max-w-2xl gap-4 rounded-2xl bg-white p-6 shadow-card" aria-label={`${kind} report form`}>
      {error && <p role="alert" className="rounded-xl bg-brick/10 p-3 text-brick">{error}</p>}
      <label className="grid gap-1" htmlFor={`${kind}-title`}>Title
        <input id={`${kind}-title`} name="title" required minLength={3} maxLength={200} autoComplete="off" className="rounded-xl border border-ink/15 p-3" placeholder="e.g. Black leather wallet" />
      </label>
      <label className="grid gap-1" htmlFor={`${kind}-description`}>Description
        <textarea id={`${kind}-description`} name="description" rows={3} maxLength={2000} className="rounded-xl border border-ink/15 p-3" placeholder="Distinctive details (engravings, stickers…). Never include your email/phone here." />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1" htmlFor={`${kind}-category`}>Category
          <select id={`${kind}-category`} name="category" className="rounded-xl border border-ink/15 p-3">
            <option value="">Auto-detect</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="grid gap-1" htmlFor={`${kind}-brand`}>Brand (optional)
          <input id={`${kind}-brand`} name="brand" maxLength={80} autoComplete="off" className="rounded-xl border border-ink/15 p-3" placeholder="e.g. Apple" />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1" htmlFor={`${kind}-colors`}>Colors
          <input id={`${kind}-colors`} name="colors" maxLength={80} autoComplete="off" className="rounded-xl border border-ink/15 p-3" placeholder="e.g. black, brown" />
        </label>
        <label className="grid gap-1" htmlFor={`${kind}-date`}>Date
          <input id={`${kind}-date`} name="date" type="date" required className="rounded-xl border border-ink/15 p-3" />
        </label>
      </div>
      <label className="grid gap-1" htmlFor={`${kind}-location`}>{kind === "lost" ? "Location lost" : "Location found"}
        <input id={`${kind}-location`} name="location" required maxLength={200} autoComplete="off" className="rounded-xl border border-ink/15 p-3" placeholder="e.g. Library, Main Desk" />
      </label>
      {kind === "lost"
        ? (
          <label className="grid gap-1" htmlFor={`${kind}-contact`}>Contact (handle)
            <input id={`${kind}-contact`} name="contact" maxLength={120} autoComplete="off" className="rounded-xl border border-ink/15 p-3" placeholder="e.g. @campus_handle" />
          </label>
        )
        : (
          <label className="grid gap-1" htmlFor={`${kind}-custody`}>Handover spot
            <input id={`${kind}-custody`} name="custody" maxLength={120} autoComplete="off" className="rounded-xl border border-ink/15 p-3" placeholder="e.g. Library desk" />
          </label>
        )}
      <label className="grid gap-1" htmlFor={`${kind}-photo`}>Photo URL (optional)
        <input id={`${kind}-photo`} value={preview} onChange={(e) => setPreview(e.target.value)} placeholder="https://…" inputMode="url" autoComplete="off" className="rounded-xl border border-ink/15 p-3" aria-describedby={preview && !previewValid ? `${kind}-photo-error` : undefined} />
      </label>
      {preview && !previewValid && <p id={`${kind}-photo-error`} role="alert" className="text-sm text-brick">Photo must be an http(s) URL.</p>}
      {preview && previewValid && (
        // User-supplied URL can be any host, so plain img with lazy loading is correct here.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Upload preview" loading="lazy" className="h-40 w-full rounded-xl object-cover" />
      )}
      <button disabled={busy} className="min-h-[44px] rounded-2xl bg-trust-600 px-4 py-3 font-semibold text-white disabled:opacity-50">
        {busy ? "Submitting…" : kind === "lost" ? "File lost report" : "File found report"}
      </button>
    </form>
  );
}
