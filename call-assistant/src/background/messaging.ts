import { Orchestrator } from "./orchestrator";
import { startCapture, stopCapture } from "./offscreenManager";
import { streamMessage } from "./anthropicClient";
import type { AnswerEvent } from "./answerPipeline";

let current: Orchestrator | null = null;
let currentTabId: number | undefined;

export function installMessagingBridge() {
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    handle(msg, sender, reply).catch(console.error);
    return true;
  });
}

async function handle(msg: any, sender: chrome.runtime.MessageSender, reply: (r: any) => void) {
  const tabId = sender.tab?.id;
  if (msg?.type === "call-started") {
    currentTabId = tabId;
    current = new Orchestrator();
    current.on("answer", (e) => broadcast(currentTabId, { type: "answer-event", event: e }));
    current.on("transcript", (t) => broadcast(currentTabId, { type: "transcript", speaker: t.speaker, text: t.text, isFinal: t.isFinal }));
    await current.startCall(msg.platform ?? "");
    if (tabId === undefined) {
      reply({ type: "status", state: "error", message: "Call tab not found" });
      return;
    }
    try {
      await startCapture(tabId);
      reply({ type: "status", state: "live" });
    } catch (error) {
      await stopCapture().catch(console.error);
      current?.endCall();
      current = null;
      currentTabId = undefined;
      reply({ type: "status", state: "error", message: (error as Error).message });
    }
    return;
  }
  if (msg?.type === "call-ended") {
    await stopCapture().catch(console.error);
    current?.endCall();
    current = null;
    currentTabId = undefined;
    reply({ type: "status", state: "idle" });
    return;
  }
  if (msg?.type === "hotkey-pressed") {
    current?.handleHotkey();
    reply({ type: "status", state: "answering" });
    return;
  }
  if (msg?.type === "direct-answer") {
    const { question, context } = msg;
    (async () => {
      try {
        for await (const event of directAnswer(question, context)) {
          broadcast(currentTabId, { type: "answer-event", event });
        }
      } catch (e) {
        broadcast(currentTabId, { type: "answer-event", event: { type: "error", message: (e as Error).message } });
      }
    })();
    reply({ type: "status", state: "answering" });
    return;
  }
  if ((msg?.type === "offscreen-transcript" || msg?.type === "content-transcript") && current) {
    const t = msg.type === "content-transcript"
      ? { speaker: msg.speaker, text: msg.text, isFinal: msg.isFinal }
      : msg.transcript;
    current.handleTranscript(t);
    reply({ type: "status", state: "live" });
    return;
  }
}

function broadcast(tabId: number | undefined, msg: any) {
  if (tabId !== undefined) chrome.tabs.sendMessage(tabId, msg).catch(() => {});
}

async function* directAnswer(question: string, context: string): AsyncGenerator<AnswerEvent> {
  const req = {
    model: "claude-sonnet-4-6",
    max_tokens: 800,
    system: "You are a real-time call assistant. Give a concise, direct answer. Be practical and immediately useful. No preamble or filler phrases.",
    messages: [{ role: "user" as const, content: context ? `Conversation so far:\n${context}\n\nAnswer this: ${question}` : `Answer this: ${question}` }],
  };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    for await (const ev of streamMessage(req, ctrl.signal)) {
      if (ev.type === "text_delta") yield { type: "answer_delta", text: ev.text };
      else if (ev.type === "message_stop") { yield { type: "complete" }; break; }
      else if (ev.type === "error") { yield { type: "error", message: ev.message }; break; }
    }
  } catch (e) {
    const err = e as Error;
    yield err.name === "AbortError" ? { type: "timeout" } : { type: "error", message: err.message };
  } finally {
    clearTimeout(timer);
  }
}
