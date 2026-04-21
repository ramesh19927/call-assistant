import { test, expect, vi, beforeEach } from "vitest";
import { runAnswer, type AnswerEvent } from "~/background/answerPipeline";
import * as anthropic from "~/background/anthropicClient";
import type { Profile } from "~/lib/profiles/types";

const profile: Profile = { id: "p", name: "SA", type: "solution_architect", promptTemplate: "sys", pinnedFilePaths: [], createdAt: 0, updatedAt: 0 };

async function* gen(...events: anthropic.StreamEvent[]) { for (const e of events) yield e; }

beforeEach(() => { vi.resetAllMocks(); });

test("text deltas produce answer_delta events ending with complete", async () => {
  vi.spyOn(anthropic, "streamMessage").mockReturnValue(gen(
    { type: "text_delta", text: "Hello" }, { type: "text_delta", text: " world" }, { type: "message_stop" },
  ) as any);
  const events: AnswerEvent[] = [];
  for await (const e of runAnswer({ profile, pinnedContent: "", recentTranscript: "", retrievedChunks: [], question: "q", enableWebSearch: true })) events.push(e);
  expect(events.map((e) => e.type)).toEqual(["answer_delta", "answer_delta", "complete"]);
});

test("tool_use emits web_search_started and web_search_ended", async () => {
  vi.spyOn(anthropic, "streamMessage").mockReturnValue(gen(
    { type: "tool_use_start", toolName: "web_search", id: "t1" },
    { type: "tool_use_stop" },
    { type: "text_delta", text: "answer" },
    { type: "message_stop" },
  ) as any);
  const types: string[] = [];
  for await (const e of runAnswer({ profile, pinnedContent: "", recentTranscript: "", retrievedChunks: [], question: "q", enableWebSearch: true })) types.push(e.type);
  expect(types).toContain("web_search_started");
  expect(types).toContain("web_search_ended");
});

test("8-second cap produces a timeout event", async () => {
  vi.useFakeTimers();
  vi.spyOn(anthropic, "streamMessage").mockImplementation((_req: any, signal?: AbortSignal) => {
    async function* slow() {
      yield { type: "text_delta", text: "beginning" } as anthropic.StreamEvent;
      await new Promise((_, reject) => {
        signal?.addEventListener("abort", () => {
          const e = new Error("aborted"); (e as any).name = "AbortError"; reject(e);
        });
      });
    }
    return slow() as any;
  });

  const events: AnswerEvent[] = [];
  const run = (async () => { for await (const e of runAnswer({ profile, pinnedContent: "", recentTranscript: "", retrievedChunks: [], question: "q", enableWebSearch: true })) events.push(e); })();
  await vi.advanceTimersByTimeAsync(8_500);
  await run;
  expect(events.map((e) => e.type)).toContain("timeout");
  vi.useRealTimers();
});
