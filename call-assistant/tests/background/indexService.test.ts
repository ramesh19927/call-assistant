import { test, expect, beforeEach, vi } from "vitest";
import { refreshAndSearch } from "~/background/indexService";
import { createProfile } from "~/lib/profiles/profiles";
import { putHandle, _resetForTests } from "~/lib/storage/db";
import * as dbModule from "~/lib/storage/db";

beforeEach(async () => {
  vi.restoreAllMocks();
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});

function fh(name: string, text: string): FileSystemFileHandle {
  const blob = new Blob([text]);
  return {
    kind: "file",
    name,
    getFile: async () => ({
      name,
      lastModified: 1,
      size: blob.size,
      type: "",
      arrayBuffer: () => blob.arrayBuffer(),
      text: () => blob.text(),
    }) as unknown as File,
  } as unknown as FileSystemFileHandle;
}

function dh(children: FileSystemHandle[]): FileSystemDirectoryHandle {
  return {
    kind: "directory",
    name: "root",
    queryPermission: vi.fn().mockResolvedValue("granted"),
    requestPermission: vi.fn().mockResolvedValue("granted"),
    values: vi.fn(async function* () { for (const c of children) yield c; }),
  } as unknown as FileSystemDirectoryHandle;
}

test("refreshAndSearch indexes and returns hits", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  const handle = dh([
    fh("resume.md", "migration postgres aurora 50M rows"),
    fh("jd.md", "we need aws backend engineer"),
  ]);

  vi.spyOn(dbModule, "getHandle").mockResolvedValue(handle);

  const { stats, search } = await refreshAndSearch(p.id);
  expect(stats.filesIndexed).toBe(2);
  const hits = await search("aws backend", 2);
  expect(hits[0]?.source).toBe("jd.md");
});

test("refreshAndSearch throws if no handle", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  await expect(refreshAndSearch(p.id)).rejects.toThrow(/no folder/i);
});
