"use client";
import { useEffect, useRef, useState } from "react";

export interface QuizQ { key: string; label: string; choices: string[]; }

export default function QuizDialog({ claimId, onDone, onClose }: {
  claimId: string;
  onDone: (r: { score: number; passed: boolean; status: string }) => void;
  /** Escape / dismiss. Closing records no attempt — only Submit does. */
  onClose?: () => void;
}) {
  const [qs, setQs] = useState<QuizQ[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [left, setLeft] = useState(2);
  const ref = useRef<HTMLDivElement>(null);
  // Stable refs: parent callbacks are inline, so don't re-subscribe on each render.
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    fetch("/api/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claimId }) })
      .then((r) => r.json())
      .then((d) => { setQs(d.questions ?? []); setLeft(d.attemptsLeft ?? 2); setAnswers(new Array(d.questions?.length ?? 0).fill(-1)); })
      .catch((e) => setError((e as Error).message));
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [claimId]);

  // Contained modal: return focus on unmount, hide the page behind from AT.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const main = document.querySelector("main");
    main?.setAttribute("inert", "");
    return () => {
      main?.removeAttribute("inert");
      prev?.focus?.();
    };
  }, []);

  // Focus the selected (or first) choice whenever the step renders.
  useEffect(() => {
    if (qs.length > 0) {
      const el = ref.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
        ?? ref.current?.querySelector<HTMLElement>('[role="radio"]');
      el?.focus();
    }
  }, [step, qs.length]);

  // Keep Tab inside the dialog.
  function trapTab(e: React.KeyboardEvent) {
    if (e.key !== "Tab" || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>("button, [href], input, [tabindex]:not([tabindex='-1'])")]
      .filter((el) => !el.hasAttribute("disabled"));
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  const q = qs[step];
  function choose(i: number) {
    const a = [...answers]; a[step] = i; setAnswers(a);
  }
  function onChoiceKey(e: React.KeyboardEvent, i: number) {
    if (!q) return;
    let next: number | null = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (i + 1) % q.choices.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (i - 1 + q.choices.length) % q.choices.length;
    if (next !== null) {
      e.preventDefault();
      choose(next);
      ref.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
    }
  }
  async function submit() {
    setError("");
    const res = await fetch("/api/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claimId, answers }) });
    const d = await res.json();
    if (!res.ok) { setError(d.locked ? "Locked out after 2 failed attempts — a moderator will review." : (d.error ?? "failed")); return; }
    doneRef.current(d);
  }

  if (!q) return <div ref={ref} className="rounded-2xl bg-white p-6 shadow-card" role="dialog" aria-modal="true" aria-label="Ownership quiz"><p>Loading questions…</p>{error && <p role="alert" className="text-brick">{error}</p>}</div>;

  return (
    <div ref={ref} onKeyDown={trapTab} className="grid gap-4 rounded-2xl bg-white p-6 shadow-card" role="dialog" aria-modal="true" aria-label="Ownership verification quiz">
      <p aria-live="polite" className="sr-only">Question {step + 1} of {qs.length}</p>
      <div className="flex gap-2" aria-hidden="true">
        {qs.map((_, i) => <span key={i} className={`h-2 w-8 rounded-full ${i === step ? "bg-trust-600" : i < step ? "bg-sage" : "bg-ink/15"}`} />)}
      </div>
      <h2 className="font-display text-lg font-bold">{q.label}</h2>
      <p className="text-sm text-ink/70">Attempts left: {left}. You need 2 of 3 correct.</p>
      {error && <p role="alert" className="text-brick">{error}</p>}
      <div className="grid gap-2" role="radiogroup" aria-label={q.label}>
        {q.choices.map((c, i) => (
          <button
            key={i} role="radio" aria-checked={answers[step] === i} tabIndex={answers[step] === i || (answers[step] === -1 && i === 0) ? 0 : -1}
            onClick={() => choose(i)} onKeyDown={(e) => onChoiceKey(e, i)}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-left ${answers[step] === i ? "border-trust-600 bg-trust-50" : "border-ink/15"}`}>
            {c}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {step > 0 && <button onClick={() => setStep(step - 1)} className="min-h-[44px] rounded-xl border border-ink/15 px-4 py-2">Back</button>}
        {step < qs.length - 1
          ? <button onClick={() => setStep(step + 1)} disabled={answers[step] === -1} className="min-h-[44px] rounded-xl bg-trust-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Next</button>
          : <button onClick={submit} disabled={answers.some((a) => a === -1)} className="min-h-[44px] rounded-xl bg-sage px-4 py-2 font-semibold text-white disabled:opacity-50">Submit answers</button>}
      </div>
    </div>
  );
}
