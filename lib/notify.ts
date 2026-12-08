import { appendNotification, newId } from "./store";

/** Local notifier: append-only notification log (offline-safe, no SMTP, no Courier SDK). */
export async function notify(to: string, event: string, message: string, refId = "", payload: unknown = {}) {
  const n = {
    id: newId("n"), userId: to, to, event,
    kind: "match_found" as const, refId, message,
    read: false, createdAt: new Date().toISOString(), payload,
  };
  try {
    await appendNotification(n);
  } catch {
    console.log(`[notify:local-fallback] to=${to} event=${event} msg=${message}`);
  }
  return n;
}
