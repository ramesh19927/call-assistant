import { test, expect } from "vitest";
import { getApiKeys, setApiKeys } from "~/lib/keys/keys";

test("unset keys return empty object", async () => {
  const k = await getApiKeys();
  expect(k).toEqual({});
});

test("setApiKeys persists both keys and allows partial updates", async () => {
  await setApiKeys({ deepgram: "dg-1", anthropic: "sk-1" });
  expect(await getApiKeys()).toEqual({ deepgram: "dg-1", anthropic: "sk-1" });
  await setApiKeys({ anthropic: "sk-2" });
  expect(await getApiKeys()).toEqual({ deepgram: "dg-1", anthropic: "sk-2" });
});
