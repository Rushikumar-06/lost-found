import type { Filter, WithId } from "mongodb";
import type { Claim, FoundItem, LostItem, Notification } from "./types";
import { db } from "./mongo.ts";

// MongoDB-backed store. No filesystem writes at runtime, so the app deploys
// unchanged to read-only/serverless hosts. Duplicate ids are rejected by
// unique indexes (atomic across instances — no in-process locking needed).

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

/** Drop the driver-added _id before returning documents to callers. */
function clean<T extends object>(doc: WithId<T>): T {
  const { _id: _omit, ...rest } = doc;
  void _omit;
  return rest as T;
}

export interface ListFilter {
  q?: string;
  category?: string;
  status?: string;
  where?: string;
  /** Max docs; clamped to 1..200, default 200 (keeps payloads bounded). */
  limit?: number;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Shared list query: selective filters run in Mongo; callers add nothing in JS. */
async function queryCollection<T extends LostItem | FoundItem>(
  name: "lost" | "found",
  f: ListFilter,
): Promise<T[]> {
  const and: Record<string, unknown>[] = [];
  const text = (f.q ?? "").trim().slice(0, 200);
  if (text) {
    const rx = { $regex: escapeRegExp(text), $options: "i" };
    and.push({ $or: [{ title: rx }, { description: rx }] });
  }
  if (f.category) and.push({ category: f.category.slice(0, 40) });
  if (f.status) and.push({ status: f.status.slice(0, 40) });
  const where = (f.where ?? "").trim().slice(0, 200);
  if (where) and.push({ "location.label": { $regex: escapeRegExp(where), $options: "i" } });
  const limit = Math.min(200, Math.max(1, Math.floor(f.limit ?? 200)));
  const docs = await (await db())
    .collection<T>(name)
    // Built from validated primitives (escaped regex, capped lengths above).
    .find((and.length ? { $and: and } : {}) as Filter<T>)
    .limit(limit)
    .toArray();
  return docs.map(clean);
}

export async function listLost(f: ListFilter = {}): Promise<LostItem[]> {
  return queryCollection<LostItem>("lost", f);
}

export async function listFound(f: ListFilter = {}): Promise<FoundItem[]> {
  return queryCollection<FoundItem>("found", f);
}

export async function listClaims(): Promise<ClaimRecord[]> {
  const docs = await (await db()).collection<ClaimRecord>("claims").find().toArray();
  return docs.map(clean);
}

export async function listNotifications(): Promise<NotificationRecord[]> {
  const docs = await (await db()).collection<NotificationRecord>("notifications").find().toArray();
  return docs.map(clean);
}

function isDuplicateKey(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === 11000;
}

export async function createLost(item: LostItem): Promise<LostItem> {
  try {
    await (await db()).collection<LostItem>("lost").insertOne(item);
    return item;
  } catch (e) {
    if (isDuplicateKey(e)) throw new Error("duplicate id");
    throw e;
  }
}

export async function createFound(item: FoundItem): Promise<FoundItem> {
  try {
    await (await db()).collection<FoundItem>("found").insertOne(item);
    return item;
  } catch (e) {
    if (isDuplicateKey(e)) throw new Error("duplicate id");
    throw e;
  }
}

export async function upsertClaim(claim: ClaimRecord): Promise<ClaimRecord> {
  await (await db()).collection<ClaimRecord>("claims").updateOne(
    { id: claim.id },
    { $set: claim },
    { upsert: true },
  );
  return claim;
}

export async function appendNotification(n: NotificationRecord): Promise<NotificationRecord> {
  await (await db()).collection<NotificationRecord>("notifications").insertOne(n);
  return n;
}

export function newId(prefix: string): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return `${prefix}_${c.randomUUID().replace(/-/g, "")}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
