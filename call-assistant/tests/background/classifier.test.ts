import { test, expect, vi, beforeEach } from "vitest";
import { isQuestionForUser } from "~/background/classifier";
import * as anthropic from "~/background/anthropicClient";

beforeEach(() => { vi.resetAllMocks(); });

test("returns true for clear questions above threshold", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: '{"yes":true,"confidence":0.9}' }] } as any);
  expect(await isQuestionForUser("Can you explain how the auth flow works?")).toBe(true);
});

test("returns false for low-confidence yes", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: '{"yes":true,"confidence":0.5}' }] } as any);
  expect(await isQuestionForUser("... and then yeah")).toBe(false);
});

test("returns false for explicit no", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: '{"yes":false,"confidence":0.9}' }] } as any);
  expect(await isQuestionForUser("Let me just share my screen.")).toBe(false);
});

test("skips utterances under 5 words without an API call", async () => {
  const spy = vi.spyOn(anthropic, "createMessage");
  expect(await isQuestionForUser("ok sure")).toBe(false);
  expect(spy).not.toHaveBeenCalled();
});

test("returns false if the LLM returns malformed JSON", async () => {
  vi.spyOn(anthropic, "createMessage").mockResolvedValue({ content: [{ type: "text", text: "maybe" }] } as any);
  expect(await isQuestionForUser("some five word or more utterance")).toBe(false);
});
