import { Orchestrator } from "./orchestrator";
import { startCapture, stopCapture } from "./offscreenManager";

let current: Orchestrator | null = null;

export function installMessagingBridge() {
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    handle(msg, sender, reply).catch(console.error);
    return true;
  });
}

async function handle(msg: any, sender: chrome.runtime.MessageSender, reply: (r: any) => void) {
  const tabId = sender.tab?.id;
  if (msg?.type === "call-started") {
    current = new Orchestrator();
    current.on("answer", (e) => broadcast(tabId, { type: "answer-event", event: e }));
    current.on("transcript", (t) => broadcast(tabId, { type: "transcript", speaker: t.speaker, text: t.text, isFinal: t.isFinal }));
    await current.startCall(msg.platform ?? "");
    if (tabId !== undefined) {
      try {
        await startCapture(tabId);
      } catch (e) {
        broadcast(tabId, { type: "status", state: "error", message: (e as Error).message });
      }
    }
    reply({ ok: true });
    return;
  }
  if (msg?.type === "call-ended") {
    await stopCapture().catch(console.error);
    current?.endCall();
    current = null;
    reply({ ok: true });
    return;
  }
  if (msg?.type === "hotkey-pressed") {
    current?.handleHotkey();
    reply({ ok: true });
    return;
  }
  if (msg?.type === "offscreen-pcm" && current) {
    current.pushPcm(msg.buffer);
    reply({ ok: true });
    return;
  }
}

function broadcast(tabId: number | undefined, msg: any) {
  if (tabId !== undefined) chrome.tabs.sendMessage(tabId, msg).catch(() => {});
}
