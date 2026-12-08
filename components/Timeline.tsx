const STAGES = ["reported", "matched", "verified", "returned"] as const;

export default function Timeline({ stage }: { stage: (typeof STAGES)[number] }) {
  const idx = STAGES.indexOf(stage);
  return (
    <ol className="flex items-center gap-0" aria-label={`Status: ${stage}`}>
      {STAGES.map((s, i) => (
        <li key={s} className="flex flex-1 items-center last:flex-none" {...(i === idx ? { "aria-current": "step" as const } : {})}>
          <span className="grid justify-items-center gap-1">
            <span className={`grid h-8 w-8 place-items-center rounded-full text-xs font-bold ${i <= idx ? "bg-sage text-white" : "bg-ink/10 text-ink/70"}`}>
              {i + 1}
            </span>
            <span className="text-[11px] capitalize text-ink/70">{s}</span>
          </span>
          {i < STAGES.length - 1 && <span className={`mx-1 mb-5 h-0 flex-1 border-t-2 border-dotted ${i < idx ? "border-sage" : "border-ink/15"}`} />}
        </li>
      ))}
    </ol>
  );
}
