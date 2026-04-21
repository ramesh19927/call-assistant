import { test, expect } from "vitest";
import { walkFolder, type FileEntry } from "~/lib/folder/walker";

function makeFile(name: string, text: string, mtime = 1): FileSystemFileHandle {
  const blob = new Blob([text]);
  return {
    kind: "file",
    name,
    getFile: async () => ({
      name,
      lastModified: mtime,
      size: blob.size,
      type: "",
      arrayBuffer: () => blob.arrayBuffer(),
      text: () => blob.text(),
    }) as unknown as File,
  } as unknown as FileSystemFileHandle;
}

function makeDir(name: string, children: Array<FileSystemHandle>): FileSystemDirectoryHandle {
  return {
    kind: "directory",
    name,
    values: async function* () { for (const c of children) yield c; },
  } as unknown as FileSystemDirectoryHandle;
}

test("walkFolder yields file entries depth-first with relative paths", async () => {
  const root = makeDir("root", [
    makeFile("a.md", "aaa", 10),
    makeDir("sub", [makeFile("b.md", "bbb", 20)]),
  ]);
  const out: FileEntry[] = [];
  for await (const e of walkFolder(root)) out.push(e);
  const paths = out.map((e) => e.relPath).sort();
  expect(paths).toEqual(["a.md", "sub/b.md"]);
});

test("walkFolder surfaces mtime and size", async () => {
  const root = makeDir("root", [makeFile("a.txt", "hi", 42)]);
  const out: FileEntry[] = [];
  for await (const e of walkFolder(root)) out.push(e);
  expect(out[0]!.mtime).toBe(42);
  expect(out[0]!.size).toBe(2);
});

test("walkFolder skips dotfiles by default", async () => {
  const root = makeDir("root", [makeFile(".hidden", "x"), makeFile("ok.md", "y")]);
  const out: FileEntry[] = [];
  for await (const e of walkFolder(root)) out.push(e);
  expect(out.map((e) => e.relPath)).toEqual(["ok.md"]);
});
