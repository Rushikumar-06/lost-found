import { MongoClient, type Db } from "mongodb";

// Single MongoDB connection for the whole process (serverless-safe: created
// lazily on first use, reused across requests in the same instance).
// MONGODB_URI is the ONLY env var (it may include the database path);
// the database is always "lost_found" so deploys need exactly one secret.

export function mongoUri(): string {
  const uri = (process.env.MONGODB_URI ?? "").trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not set (e.g. mongodb://127.0.0.1:27017 or a MongoDB Atlas URI)");
  }
  return uri;
}

const FALLBACK_DB = "lost_found";

/** Database comes from the URI path (e.g. .../myapp?retryWrites=...), else the default. */
export function dbNameFromUri(uri: string): string {
  const m = /^mongodb(\+srv)?:\/\/[^/]*\/([^?]*)/.exec(uri.trim());
  const raw = (m?.[2] ?? "").split("/")[0]!.trim();
  if (!raw) return FALLBACK_DB;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

let client: MongoClient | null = null;
let indexesReadyFor: string | null = null;

export async function db(): Promise<Db> {
  if (!client) {
    client = new MongoClient(mongoUri(), { serverSelectionTimeoutMS: 5000 });
    await client.connect();
  }
  const name = dbNameFromUri(mongoUri());
  const database = client.db(name);
  if (indexesReadyFor !== name) {
    await Promise.all([
      database.collection("lost").createIndex({ id: 1 }, { unique: true }),
      database.collection("found").createIndex({ id: 1 }, { unique: true }),
      database.collection("claims").createIndex({ id: 1 }, { unique: true }),
      database.collection("claims").createIndex({ claimant: 1, status: 1 }),
      database.collection("notifications").createIndex({ to: 1, createdAt: -1 }),
      database.collection("lost").createIndex({ category: 1, status: 1 }),
      database.collection("found").createIndex({ category: 1, status: 1 }),
    ]);
    indexesReadyFor = name;
  }
  return database;
}

/** Close the shared client (tests / scripts; the server process exits instead). */
export async function closeMongo(): Promise<void> {
  await client?.close().catch(() => undefined);
  client = null;
  indexesReadyFor = null;
}
