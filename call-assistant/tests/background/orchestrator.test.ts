import { test, expect, vi, beforeEach } from "vitest";
import { Orchestrator } from "~/background/orchestrator";
import * as dg from "~/background/deepgramClient";
import * as cls from "~/background/classifier";
import * as ao from "~/background/answerOrchestrator";
import type { AnswerEvent } from "~/background/answerPipeline";

async function* gen(...events: AnswerEvent[]) { for (const e of events) yield e; }

beforeEach(() => { vi.resetAllMocks(); });

test("startCall opens deepgram", async () => {
  const dgSpy = vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  const orch = new Orchestrator();
  await orch.startCall("meet");
  expect(dgSpy).toHaveBeenCalled();
});

test("final other-speaker transcript >=5 words triggers classifier", async () => {
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  const clsSpy = vi.spyOn(cls, "isQuestionForUser").mockResolvedValue(false);
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "one two three four five six", isFinal: true });
  await orch.flush();
  expect(clsSpy).toHaveBeenCalled();
});

test("classifier-positive triggers answer pipeline", async () => {
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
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
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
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
  vi.spyOn(dg, "openDeepgram").mockResolvedValue({ sendPcm: () => {}, close: () => {} } as any);
  const answerSpy = vi.spyOn(ao, "answerForActiveProfile").mockReturnValue(gen({ type: "complete" }));
  const orch = new Orchestrator();
  await orch.startCall("meet");
  orch.handleTranscript({ speaker: "other", text: "irrelevant short", isFinal: true });
  orch.handleHotkey();
  await orch.flush();
  expect(answerSpy).toHaveBeenCalled();
});
