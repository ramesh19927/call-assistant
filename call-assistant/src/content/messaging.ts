import type { Platform } from "./call-detection/types";
import type { AnswerEvent } from "~/background/answerPipeline";

export type FromContent =
  | { type: "call-started"; platform: Platform }
  | { type: "call-ended" }
  | { type: "hotkey-pressed" }
  | { type: "content-transcript"; speaker: "other" | "me"; text: string; isFinal: boolean }
  | { type: "direct-answer"; question: string; context: string };

export type FromBackground =
  | { type: "transcript"; speaker: "other" | "me"; text: string; isFinal: boolean }
  | { type: "answer-event"; event: AnswerEvent }
  | { type: "capture-armed" }
  | { type: "status"; state: "idle" | "ready" | "live" | "answering" | "searching" | "error"; message?: string };

export function sendToBackground(msg: FromContent): Promise<FromBackground | undefined> {
  return chrome.runtime.sendMessage(msg);
}

export function onMessageFromBackground(cb: (msg: FromBackground) => void): void {
  chrome.runtime.onMessage.addListener((m) => { cb(m); return false; });
}
