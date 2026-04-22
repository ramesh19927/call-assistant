import { expect, test, vi } from "vitest";
import { buildPinnedContext, normalizePinnedPath } from "~/lib/folder/pinned";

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

function dh(name: string, children: FileSystemHandle[]): FileSystemDirectoryHandle {
  const byName = new Map(children.map((child) => [child.name, child]));
  return {
    kind: "directory",
    name,
    getFileHandle: async (childName: string) => {
      const child = byName.get(childName);
      if (!child || child.kind !== "file") throw new Error(`Missing file ${childName}`);
      return child as FileSystemFileHandle;
    },
    getDirectoryHandle: async (childName: string) => {
      const child = byName.get(childName);
      if (!child || child.kind !== "directory") throw new Error(`Missing directory ${childName}`);
      return child as FileSystemDirectoryHandle;
    },
  } as unknown as FileSystemDirectoryHandle;
}

test("normalizePinnedPath trims, normalizes separators, and rejects traversal", () => {
  expect(normalizePinnedPath(" ./docs\\resume.md ")).toBe("docs/resume.md");
  expect(normalizePinnedPath("../resume.md")).toBeNull();
  expect(normalizePinnedPath("")).toBeNull();
});

test("buildPinnedContext reads configured pinned files from nested paths", async () => {
  const root = dh("root", [
    fh("resume.md", "Led migrations for 50M rows."),
    dh("docs", [fh("jd.md", "Need Kafka and AWS depth.")]),
  ]);

  const context = await buildPinnedContext(root, ["resume.md", "docs/jd.md"]);

  expect(context).toContain("File: resume.md");
  expect(context).toContain("Led migrations for 50M rows.");
  expect(context).toContain("File: docs/jd.md");
  expect(context).toContain("Need Kafka and AWS depth.");
});

test("buildPinnedContext skips invalid and missing pinned paths", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const root = dh("root", [fh("resume.md", "hello")]);

  const context = await buildPinnedContext(root, ["resume.md", "../bad.md", "missing.md"]);

  expect(context).toContain("File: resume.md");
  expect(context).not.toContain("missing.md");
  expect(warn).toHaveBeenCalled();
});
