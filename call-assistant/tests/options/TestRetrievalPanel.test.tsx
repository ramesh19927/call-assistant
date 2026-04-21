import { render, screen, fireEvent, waitFor } from "@testing-library/preact";
import { test, expect, beforeEach, vi } from "vitest";
import { TestRetrievalPanel } from "~/options/TestRetrievalPanel";
import { createProfile } from "~/lib/profiles/profiles";
import { _resetForTests } from "~/lib/storage/db";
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

test("refresh index → search → top hits render", async () => {
  const p = await createProfile({ name: "X", type: "general" });
  const handle = dh([
    fh("resume.md", "migrated postgres to aurora"),
    fh("jd.md", "looking for aws backend engineer"),
  ]);

  vi.spyOn(dbModule, "getHandle").mockResolvedValue(handle);

  render(<TestRetrievalPanel profileId={p.id} />);

  fireEvent.click(screen.getByRole("button", { name: /refresh index/i }));
  await waitFor(() => expect(screen.getByText(/files indexed/i)).toBeTruthy());

  fireEvent.input(screen.getByLabelText(/query/i), { target: { value: "aws backend" } });
  fireEvent.click(screen.getByRole("button", { name: /search/i }));
  await waitFor(() => expect(screen.getByText(/jd\.md/)).toBeTruthy());
});
