import { test, expect, vi, beforeEach } from "vitest";
import { createMessage, streamMessage } from "~/background/anthropicClient";

const mockFetch = vi.fn();
beforeEach(() => {
  mockFetch.mockReset();
  globalThis.fetch = mockFetch as any;
  (globalThis as any).chrome ??= {};
  (globalThis as any).chrome.storage = {
    local: { get: async () => ({ apiKeys: { anthropic: "sk-test" } }), set: async () => {} },
  };
});

test("createMessage posts to /v1/messages with api-key header and returns json", async () => {
  mockFetch.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ content: [{ type: "text", text: "hi" }], usage: { input_tokens: 10, output_tokens: 1 } }),
  });
  const res = await createMessage({ model: "claude-haiku-4-5", max_tokens: 10, messages: [{ role: "user", content: "q" }] });
  expect(res.content[0].text).toBe("hi");
  const [url, init] = mockFetch.mock.calls[0]!;
  expect(url).toBe("https://api.anthropic.com/v1/messages");
  expect((init.headers as any)["x-api-key"]).toBe("sk-test");
  expect((init.headers as any)["anthropic-version"]).toBe("2023-06-01");
});

test("createMessage throws with status and error message on non-ok", async () => {
  mockFetch.mockResolvedValueOnce({
    ok: false, status: 401,
    json: async () => ({ error: { message: "invalid key" } }),
  });
  await expect(createMessage({ model: "m", max_tokens: 1, messages: [] })).rejects.toThrow(/401.*invalid key/i);
});

test("streamMessage emits text deltas from SSE", async () => {
  const encoder = new TextEncoder();
  const chunks = [
    `event: message_start\ndata: {"type":"message_start"}\n\n`,
    `event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}\n\n`,
    `event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" world"}}\n\n`,
    `event: message_stop\ndata: {"type":"message_stop"}\n\n`,
  ];
  const body = new ReadableStream<Uint8Array>({ start(c) { for (const ch of chunks) c.enqueue(encoder.encode(ch)); c.close(); } });
  mockFetch.mockResolvedValueOnce({ ok: true, body });

  const out: string[] = [];
  for await (const ev of streamMessage({ model: "m", max_tokens: 10, messages: [{ role: "user", content: "hi" }] })) {
    if (ev.type === "text_delta") out.push(ev.text);
  }
  expect(out.join("")).toBe("Hello world");
});

test("streamMessage surfaces tool_use events", async () => {
  const encoder = new TextEncoder();
  const chunks = [
    `event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"t1","name":"web_search","input":{}}}\n\n`,
    `event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n`,
    `event: message_stop\ndata: {"type":"message_stop"}\n\n`,
  ];
  const body = new ReadableStream<Uint8Array>({ start(c) { for (const ch of chunks) c.enqueue(encoder.encode(ch)); c.close(); } });
  mockFetch.mockResolvedValueOnce({ ok: true, body });

  const out: string[] = [];
  for await (const ev of streamMessage({ model: "m", max_tokens: 10, messages: [] })) out.push(ev.type);
  expect(out).toContain("tool_use_start");
});
