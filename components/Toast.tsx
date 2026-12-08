"use client";
import { useEffect, useState } from "react";

export interface ToastMsg { id: number; text: string; kind: "ok" | "err"; }

let pushToast: ((t: Omit<ToastMsg, "id">) => void) | null = null;
export function toast(text: string, kind: ToastMsg["kind"] = "ok") {
  pushToast?.({ text, kind });
}

export default function Toast() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    let n = 0;
    pushToast = (t) => {
      const id = ++n;
      setItems((xs) => [...xs, { ...t, id }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4000);
    };
    return () => { pushToast = null; };
  }, []);
  return (
    <div className="fixed bottom-4 left-1/2 z-50 grid -translate-x-1/2 gap-2" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-white shadow-card ${t.kind === "ok" ? "bg-sage" : "bg-brick"}`}>
          <span>{t.text}</span>
          <button onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))} className="min-h-[44px] underline" aria-label="Dismiss notification">Dismiss</button>
        </div>
      ))}
    </div>
  );
}
