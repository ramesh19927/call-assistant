import { test, expect, vi, beforeEach } from "vitest";
import { Orchestrator } from "~/background/orchestrator";
import * as cls from "~/background/classifier";
import * as ao from "~/background/answerOrchestrator";
import type { AnswerEvent } from "~/background/answerPipeline";

async function* gen(...events: AnswerEvent[]) { for (const e of events) yield e; }

beforeEach(() => { vi.resetAllMocks(); });

test("startCall resets state (Deepgram now lives in offscreen doc)", async () => {
  const orch = new Orchestrator();
  await orch.startCall("meet"); // should not throw; no Deepgram call from SW
});

test("final other-speaker transcript >=5 words triggers classifier", async () => {
  const clsSpy = vi.spyOn(cls, "isQuestionForUser").mockResolvedValue(false);
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "one two three four five six", isFinal: true });
  await orch.flush();
  expect(clsSpy).toHaveBeenCalled();
});

test("classifier-positive triggers answer pipeline", async () => {
  vi.spyOn(cls, "isQuestionForUser").mockResolvedValue(true);
  const answerSpy = vi.spyOn(ao, "answerForActiveProfile").mockReturnValue(gen({ type: "complete" }));
  const orch = new Orchestrator();
  const events: AnswerEvent[] = [];
  orch.on("answer", (e) => events.push(e));
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "tell me about your migration experience please", isFinal: true });
  await orch.flush();
  expect(answerSpy).toHaveBeenCalled();
  expect(events.some((e) => e.type === "complete")).toBe(true);
});

test("rate limit: two questions within 8s fire answer only once", async () => {
  vi.spyOn(cls, "isQuestionForUser").mockResolvedValue(true);
  const answerSpy = vi.spyOn(ao, "answerForActiveProfile").mockReturnValue(gen({ type: "complete" }));
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "tell me about your migration experience please", isFinal: true });
  await orch.flush();
  orch.handleTranscript({ speaker: "other", text: "and another detailed follow-up question right now", isFinal: true });
  await orch.flush();
  expect(answerSpy).toHaveBeenCalledTimes(1);
});

test("hotkey bypasses classifier and rate limit", async () => {
  const answerSpy = vi.spyOn(ao, "answerForActiveProfile").mockReturnValue(gen({ type: "complete" }));
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "irrelevant short", isFinal: true });
  orch.handleHotkey();
  await orch.flush();
  expect(answerSpy).toHaveBeenCalled();
});
