import { mapDirectionsUrl, mapEmbedUrl } from "@/lib/google";

export default function MapEmbed({ query, compact = false }: { query: string; compact?: boolean }) {
  const src = mapEmbedUrl(query);
  return (
    <figure className="overflow-hidden rounded-2xl bg-white shadow-card">
      <iframe
        title={`Map of ${query}`}
        src={src}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className={compact ? "h-40 w-full border-0" : "h-56 w-full border-0"}
      />
      <figcaption className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
        <span className="truncate text-ink/70">{query}</span>
        <a href={mapDirectionsUrl(query)} target="_blank" rel="noopener noreferrer" className="shrink-0 underline">
          Open in Maps
        </a>
      </figcaption>
    </figure>
  );
}
