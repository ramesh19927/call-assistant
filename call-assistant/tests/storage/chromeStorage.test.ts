import { test, expect } from "vitest";
import { getItem, setItem, removeItem } from "~/lib/storage/chromeStorage";

test("setItem then getItem round-trips", async () => {
  await setItem("k", { a: 1 });
  const v = await getItem<{ a: number }>("k");
  expect(v).toEqual({ a: 1 });
});

test("getItem returns undefined for missing key", async () => {
  const v = await getItem<string>("missing");
  expect(v).toBeUndefined();
});

test("removeItem clears the value", async () => {
  await setItem("x", 1);
  await removeItem("x");
  const v = await getItem("x");
  expect(v).toBeUndefined();
});
