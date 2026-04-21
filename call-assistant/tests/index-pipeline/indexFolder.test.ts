import { test, expect, beforeEach } from "vitest";
import { indexFolder, type IndexStats } from "~/lib/index-pipeline/indexFolder";
import { getChunksForProfile, _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});

function fh(name: string, text: string, mtime = 1): FileSystemFileHandle {
  return {
    kind: "file",
    name,
    getFile: async () => new File([new Blob([text])], name, { lastModified: mtime }),
  } as unknown as FileSystemFileHandle;
}

function dh(name: string, children: FileSystemHandle[]): FileSystemDirectoryHandle {
  return {
    kind: "directory",
    name,
    values: async function* () { for (const c of children) yield c; },
  } as unknown as FileSystemDirectoryHandle;
}

test("indexes text files, produces chunks, stats add up", async () => {
  const root = dh("root", [
    fh("a.md", "one two three"),
    fh("b.txt", "four five six"),
    fh("ignore.png", "binary-ish"),
  ]);
  const stats: IndexStats = await indexFolder("p1", root);
  expect(stats.filesIndexed).toBe(2);
  expect(stats.filesSkipped).toBe(1);
  expect(stats.chunks).toBeGreaterThanOrEqual(2);
  expect((await getChunksForProfile("p1")).length).toBe(stats.chunks);
});

test("re-running with unchanged files keeps the same chunk count", async () => {
  const root = dh("root", [fh("a.md", "content here", 10)]);
  const first = await indexFolder("p1", root);
  const second = await indexFolder("p1", root);
  expect(second.chunks).toBe(first.chunks);
  expect(second.filesReused).toBe(1);
});

test("respects profileId isolation (p2 doesn't see p1's chunks)", async () => {
  await indexFolder("p1", dh("r", [fh("x.md", "alpha beta")]));
  expect(await getChunksForProfile("p2")).toHaveLength(0);
});
