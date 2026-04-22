import { test, expect, vi, beforeEach } from "vitest";
import { answerForActiveProfile } from "~/background/answerOrchestrator";
import * as indexSvc from "~/background/indexService";
import * as answerPipe from "~/background/answerPipeline";
import { createProfile, setActiveProfile } from "~/lib/profiles/profiles";
import { _resetForTests } from "~/lib/storage/db";
import * as dbModule from "~/lib/storage/db";

async function* gen(...events: answerPipe.AnswerEvent[]) { for (const e of events) yield e; }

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
  const byName = new Map(children.map((child) => [child.name, child]));
  return {
    kind: "directory",
    name: "root",
    getFileHandle: async (name: string) => {
      const child = byName.get(name);
      if (!child || child.kind !== "file") throw new Error(`Missing file ${name}`);
      return child as FileSystemFileHandle;
    },
    getDirectoryHandle: async (name: string) => {
      const child = byName.get(name);
      if (!child || child.kind !== "directory") throw new Error(`Missing directory ${name}`);
      return child as FileSystemDirectoryHandle;
    },
  } as unknown as FileSystemDirectoryHandle;
}

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
  vi.resetAllMocks();
});

test("retrieves chunks and calls runAnswer for the active profile", async () => {
  const p = await createProfile({ name: "SA", type: "solution_architect", pinnedFilePaths: ["resume.md"] });
  await setActiveProfile(p.id);

  vi.spyOn(indexSvc, "refreshAndSearch").mockResolvedValue({
    stats: { filesIndexed: 1, filesSkipped: 0, filesReused: 0, chunks: 1, totalTokens: 10 },
    search: async () => [{ id: "c1", source: "notes.md", text: "kafka", tokens: 0, score: 1 }],
  } as any);
  vi.spyOn(dbModule, "getHandle").mockResolvedValue(dh([fh("resume.md", "Built Kafka pipelines at Acme.")]));
  const spy = vi.spyOn(answerPipe, "runAnswer").mockReturnValue(gen({ type: "complete" }));

  for await (const _ of answerForActiveProfile({ recentTranscript: "", question: "Which queue?" })) { /* drain */ }

  const arg = spy.mock.calls[0]![0];
  expect(arg.question).toBe("Which queue?");
  expect(arg.retrievedChunks[0]?.source).toBe("notes.md");
  expect(arg.profile.id).toBe(p.id);
  expect(arg.pinnedContent).toContain("Built Kafka pipelines at Acme.");
});

test("throws if no active profile", async () => {
  const run = async () => { for await (const _ of answerForActiveProfile({ recentTranscript: "", question: "q" })) {} };
  await expect(run()).rejects.toThrow(/no active profile/i);
});
