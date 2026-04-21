import { streamMessage } from "./anthropicClient";
import { buildAnswerRequest, type BuildArgs } from "~/lib/prompts/answer";

export type AnswerEvent =
  | { type: "answer_delta"; text: string }
  | { type: "web_search_started" }
  | { type: "web_search_ended" }
  | { type: "complete" }
  | { type: "timeout" }
  | { type: "error"; message: string };

const TIMEOUT_MS = 8_000;

export async function* runAnswer(args: BuildArgs, signal?: AbortSignal): AsyncGenerator<AnswerEvent, void, unknown> {
  const req = buildAnswerRequest(args);
  const ctrl = new AbortController();
  if (signal) signal.addEventListener("abort", () => ctrl.abort());
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  let searching = false;

  try {
    for await (const ev of streamMessage(req, ctrl.signal)) {
      if (ev.type === "text_delta") {
        yield { type: "answer_delta", text: ev.text };
      } else if (ev.type === "tool_use_start" && ev.toolName === "web_search") {
        searching = true;
        yield { type: "web_search_started" };
      } else if (ev.type === "tool_use_stop" && searching) {
        searching = false;
        yield { type: "web_search_ended" };
      } else if (ev.type === "message_stop") {
        yield { type: "complete" };
        break;
      } else if (ev.type === "error") {
        yield { type: "error", message: ev.message };
        break;
      }
    }
  } catch (e) {
    if ((e as any)?.name === "AbortError") yield { type: "timeout" };
    else yield { type: "error", message: (e as Error).message };
  } finally {
    clearTimeout(timer);
  }
}
