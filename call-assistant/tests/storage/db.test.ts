import { test, expect, beforeEach } from "vitest";
import { openDb, putChunk, getChunksForProfile, clearProfileChunks, putHandle, getHandle, deleteHandle, _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  await _resetForTests();
  // Clear all data from the stores
  const db = await openDb();
  await db.clear("chunks");
  await db.clear("handles");
});

test("putChunk + getChunksForProfile round-trips", async () => {
  await openDb();
  await putChunk({ profileId: "p1", id: "a", source: "x.md", text: "hello", tokens: 1, mtime: 1 });
  await putChunk({ profileId: "p1", id: "b", source: "y.md", text: "world", tokens: 1, mtime: 1 });
  await putChunk({ profileId: "p2", id: "c", source: "z.md", text: "nope", tokens: 1, mtime: 1 });

  const chunks = await getChunksForProfile("p1");
  expect(chunks.map((c) => c.id).sort()).toEqual(["a", "b"]);
}, { timeout: 10000 });

test("clearProfileChunks removes only that profile's chunks", async () => {
  await openDb();
  await putChunk({ profileId: "p1", id: "a", source: "x", text: "", tokens: 0, mtime: 0 });
  await putChunk({ profileId: "p2", id: "b", source: "y", text: "", tokens: 0, mtime: 0 });
  await clearProfileChunks("p1");
  expect(await getChunksForProfile("p1")).toHaveLength(0);
  expect(await getChunksForProfile("p2")).toHaveLength(1);
}, { timeout: 10000 });

test("putHandle + getHandle + deleteHandle round-trip", async () => {
  await openDb();
  const fake = { name: "fake-dir" } as unknown as FileSystemDirectoryHandle;
  await putHandle("p1", fake);
  expect(await getHandle("p1")).toEqual(fake);
  await deleteHandle("p1");
  expect(await getHandle("p1")).toBeUndefined();
}, { timeout: 10000 });
