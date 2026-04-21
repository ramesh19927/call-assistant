import { test, expect, vi, beforeEach } from "vitest";
import { pickFolder, restoreFolder, requestPermissionIfNeeded } from "~/lib/folder/handle";
import { putHandle, getHandle, _resetForTests } from "~/lib/storage/db";

beforeEach(async () => {
  _resetForTests();
  await new Promise<void>((res) => {
    const r = indexedDB.deleteDatabase("call-assistant");
    r.onsuccess = r.onerror = r.onblocked = () => res();
  });
});

test("pickFolder calls showDirectoryPicker and persists the handle", async () => {
  const fakeHandle = { name: "fake" } as unknown as FileSystemDirectoryHandle;
  (window as any).showDirectoryPicker = vi.fn().mockResolvedValue(fakeHandle);
  const h = await pickFolder("p1");
  expect(h).toBe(fakeHandle);
  expect(await getHandle("p1")).toEqual(fakeHandle);
});

test("restoreFolder returns undefined when nothing stored", async () => {
  expect(await restoreFolder("missing")).toBeUndefined();
});

test("requestPermissionIfNeeded reuses granted, re-requests prompt", async () => {
  const granted = { name: "g", queryPermission: vi.fn().mockResolvedValue("granted") } as unknown as FileSystemDirectoryHandle;
  const prompted = {
    name: "p",
    queryPermission: vi.fn().mockResolvedValue("prompt"),
    requestPermission: vi.fn().mockResolvedValue("granted"),
  } as unknown as FileSystemDirectoryHandle;
  expect(await requestPermissionIfNeeded(granted)).toBe(true);
  expect(await requestPermissionIfNeeded(prompted)).toBe(true);
  expect((prompted as any).requestPermission).toHaveBeenCalled();
});

test("requestPermissionIfNeeded returns false when denied", async () => {
  const denied = {
    queryPermission: vi.fn().mockResolvedValue("prompt"),
    requestPermission: vi.fn().mockResolvedValue("denied"),
  } as unknown as FileSystemDirectoryHandle;
  expect(await requestPermissionIfNeeded(denied)).toBe(false);
});
