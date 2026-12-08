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
function clean<T extends object>(doc: T & { _id?: unknown }): T {
  const { _id: _omit, ...rest } = doc;
  void _omit;
  return rest as T;
}

export async function listLost(): Promise<LostItem[]> {
  const docs = await (await db()).collection<LostItem>("lost").find().toArray();
  return docs.map(clean);
}

export async function listFound(): Promise<FoundItem[]> {
  const docs = await (await db()).collection<FoundItem>("found").find().toArray();
  return docs.map(clean);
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
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
