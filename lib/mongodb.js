import { MongoClient } from "mongodb";

const globalForMongo = globalThis;

function getMongoUri() {
  return (process.env.MONGODB_URI || "").trim();
}

export function isMongoConfigured() {
  return Boolean(getMongoUri());
}

/**
 * Returns a connected MongoClient reused across Next.js HMR and serverless invocations.
 */
export async function getMongoClient() {
  const uri = getMongoUri();
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.");
  }

  if (!globalForMongo.__dkkMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
    });

    globalForMongo.__dkkMongoClientPromise = client.connect().catch((err) => {
      globalForMongo.__dkkMongoClientPromise = null;
      throw err;
    });
  }

  return globalForMongo.__dkkMongoClientPromise;
}

/**
 * Returns the configured MongoDB database instance (defaults to URI database or "test").
 */
export async function getDb() {
  const client = await getMongoClient();
  const dbName = process.env.MONGODB_DB?.trim() || undefined;
  return client.db(dbName);
}

/**
 * Ensures required indexes exist on MongoDB collections once per runtime.
 */
export async function ensureIndexes() {
  if (globalForMongo.__dkkMongoIndexesPromise) {
    return globalForMongo.__dkkMongoIndexesPromise;
  }

  globalForMongo.__dkkMongoIndexesPromise = (async () => {
    const db = await getDb();
    const alumniCol = db.collection("alumni");
    const qualCol = db.collection("qualifications");

    await Promise.all([
      alumniCol.createIndex({ registrationIdLower: 1 }, { unique: true }),
      alumniCol.createIndex({ fullName: 1 }),
      alumniCol.createIndex({ isReported: 1, reportedTimestamp: -1 }),
      qualCol.createIndex({ type: 1, valueLower: 1 }, { unique: true }),
    ]);

    return true;
  })().catch((err) => {
    globalForMongo.__dkkMongoIndexesPromise = null;
    throw err;
  });

  return globalForMongo.__dkkMongoIndexesPromise;
}

/**
 * Convenience accessor for all application collections with indexes ensured.
 */
export async function getCollections() {
  const db = await getDb();
  await ensureIndexes();
  return {
    db,
    alumni: db.collection("alumni"),
    qualifications: db.collection("qualifications"),
    settings: db.collection("settings"),
  };
}
