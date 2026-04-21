import { test, expect } from "vitest";

test("chrome storage mock round-trips", async () => {
  await chrome.storage.local.set({ foo: "bar" });
  const r = await chrome.storage.local.get("foo");
  expect(r).toEqual({ foo: "bar" });
});

test("fake-indexeddb is available", async () => {
  const db = await new Promise<IDBDatabase>((res, rej) => {
    const req = indexedDB.open("test", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("s");
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  expect(db.name).toBe("test");
  db.close();
});
