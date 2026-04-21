import { openDB, type IDBPDatabase } from "idb";

export interface Chunk {
  profileId: string;
  id: string;
  source: string;
  text: string;
  tokens: number;
  mtime: number;
}

interface Schema {
  handles: { key: string; value: { profileId: string; handle: FileSystemDirectoryHandle } };
  chunks: {
    key: [string, string]; // [profileId, chunkId]
    value: Chunk;
    indexes: { byProfile: string };
  };
}

let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

export function openDb(): Promise<IDBPDatabase<Schema>> {
  if (!dbPromise) {
    dbPromise = openDB<Schema>("call-assistant", 1, {
      upgrade(db) {
        db.createObjectStore("handles", { keyPath: "profileId" });
        const c = db.createObjectStore("chunks", { keyPath: ["profileId", "id"] });
        c.createIndex("byProfile", "profileId", { unique: false });
      },
    });
  }
  return dbPromise;
}

export async function _resetForTests() {
  // Close the current database if it exists
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
  }
  dbPromise = null;
}

export async function putHandle(profileId: string, handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openDb();
  await db.put("handles", { profileId, handle });
}

export async function getHandle(profileId: string): Promise<FileSystemDirectoryHandle | undefined> {
  const db = await openDb();
  const row = await db.get("handles", profileId);
  return row?.handle;
}

export async function deleteHandle(profileId: string): Promise<void> {
  const db = await openDb();
  await db.delete("handles", profileId);
}

export async function putChunk(c: Chunk): Promise<void> {
  const db = await openDb();
  await db.put("chunks", c);
}

export async function getChunksForProfile(profileId: string): Promise<Chunk[]> {
  const db = await openDb();
  return db.getAllFromIndex("chunks", "byProfile", profileId);
}

export async function clearProfileChunks(profileId: string): Promise<void> {
  const db = await openDb();
  const allKeys = await db.getAllKeysFromIndex("chunks", "byProfile", profileId);
  for (const key of allKeys) {
    await db.delete("chunks", key);
  }
}
