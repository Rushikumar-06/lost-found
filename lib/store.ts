import { promises as fs } from "fs";
import path from "path";
import type { Claim, FoundItem, LostItem, Notification } from "./types";

export function dataDir(): string {
  return process.env.DATA_DIR ?? path.join(process.cwd(), "data");
}

const queues = new Map<string, Promise<unknown>>();
function queued<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(key, next.catch(() => undefined));
  return next;
}

async function readFile<T>(name: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(path.join(dataDir(), name), "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return (Array.isArray(fallback) ? (Array.isArray(parsed) ? parsed : fallback) : parsed) as T;
  } catch {
    return fallback;
  }
}

async function writeFileAtomic(name: string, value: unknown): Promise<void> {
  const dir = dataDir();
  await fs.mkdir(dir, { recursive: true });
  const tmp = path.join(dir, `${name}.${process.pid}.tmp`);
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), "utf8");
  await fs.rename(tmp, path.join(dir, name));
}

export type ClaimRecord = Omit<Claim, "status" | "claimantId"> & {
  claimantId: string;
  lostId: string;
  foundId: string | null;
  claimant: string;
  quizScore: number | null;
  attempts: number;
  status: "pending" | "verified" | "approved" | "rejected" | "handed_over";
  /** Server-side per-claim quiz seed. Older claims without one fall back to the claim id. */
  quizSeed: string;
};

/** Public item view: strips contact handles and owner ids from list/detail payloads. */
export function publicItem(item: LostItem): Omit<LostItem, "contact" | "ownerId">;
export function publicItem(item: FoundItem): Omit<FoundItem, "custody" | "ownerId">;
export function publicItem(item: object): object {
  const { contact: _c, custody: _k, ownerId: _o, ...rest } = item as Record<string, unknown>;
  void _c; void _k; void _o;
  return rest;
}

export type NotificationRecord = Notification & { to: string; event: string; payload: unknown };

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;
export const isLost = (v: unknown): v is LostItem =>
  isObj(v) && (v as { kind?: unknown }).kind === "lost" && typeof (v as { id?: unknown }).id === "string";
export const isFound = (v: unknown): v is FoundItem =>
  isObj(v) && (v as { kind?: unknown }).kind === "found" && typeof (v as { id?: unknown }).id === "string";

// Lost
export const listLost = () => readFile<LostItem[]>("lost.json", []);
export const listFound = () => readFile<FoundItem[]>("found.json", []);
export const listClaims = () => readFile<ClaimRecord[]>("claims.json", []);
export const listNotifications = () => readFile<NotificationRecord[]>("notifications.json", []);

export function createLost(item: LostItem): Promise<LostItem> {
  return queued("lost.json", async () => {
    const all = await listLost();
    if (all.some((x) => x.id === item.id)) throw new Error("duplicate id");
    all.push(item);
    await writeFileAtomic("lost.json", all);
    return item;
  });
}

export function createFound(item: FoundItem): Promise<FoundItem> {
  return queued("found.json", async () => {
    const all = await listFound();
    if (all.some((x) => x.id === item.id)) throw new Error("duplicate id");
    all.push(item);
    await writeFileAtomic("found.json", all);
    return item;
  });
}

export function upsertClaim(claim: ClaimRecord): Promise<ClaimRecord> {
  return queued("claims.json", async () => {
    const all = await listClaims();
    const i = all.findIndex((c) => c.id === claim.id);
    if (i >= 0) all[i] = claim;
    else all.push(claim);
    await writeFileAtomic("claims.json", all);
    return claim;
  });
}

export function appendNotification(n: NotificationRecord): Promise<NotificationRecord> {
  return queued("notifications.json", async () => {
    const all = await listNotifications();
    all.push(n);
    await writeFileAtomic("notifications.json", all);
    return n;
  });
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
