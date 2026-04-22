import { observeCallState } from "./call-detection";
import { installHotkey } from "./hotkey";
import { sendToBackground, onMessageFromBackground } from "./messaging";
import {
  setStatus, appendAnswerDelta, appendTranscriptLog,
  setInterimTranscript, archiveAnswer, update, registerAnswerCallback,
} from "./overlay/controller";
import { openDeepgram, type DeepgramClient } from "~/background/deepgramClient";

console.log("[call-assistant] content script mounted on", location.host);

setStatus("idle");

// Rolling buffer of final transcript lines for answer context
const recentLines: Array<{ speaker: "other" | "me"; text: string }> = [];

function triggerAnswer() {
  const last = recentLines[recentLines.length - 1];
  const question = last?.text ?? "(no recent speech — speak something first)";
  const context = recentLines.slice(-12)
    .map((l) => `${l.speaker === "other" ? "Them" : "You"}: ${l.text}`)
    .join("\n");
  sendToBackground({ type: "direct-answer", question, context }).catch(() => {});
}

registerAnswerCallback(triggerAnswer);

let activePlatform: string | null = null;
let dgClient: DeepgramClient | null = null;
let micCtx: AudioContext | null = null;

async function startDeepgramMic(tabStreamId?: string) {
  try {
    let tabStream: MediaStream | null = null;
    if (tabStreamId) {
      tabStream = await (navigator.mediaDevices as any).getUserMedia({
        audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: tabStreamId } },
      }).catch(() => null);
    }

    dgClient = await openDeepgram({
      onTranscript: (t) => {
        if (t.isFinal) {
          recentLines.push({ speaker: t.speaker, text: t.text });
          if (recentLines.length > 60) recentLines.shift();
          appendTranscriptLog(t.speaker, t.text);
          sendToBackground({ type: "content-transcript", speaker: t.speaker, text: t.text, isFinal: true }).catch(() => {});
        } else {
          setInterimTranscript(t.text);
        }
      },
      onClose: () => { dgClient = null; },
      onError: (e) => console.error("[content] Deepgram error", e),
    });

    const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    micCtx = new AudioContext({ sampleRate: 48000 });
    await micCtx.audioWorklet.addModule(chrome.runtime.getURL("src/content/pcm-worklet.js"));

    const node = new AudioWorkletNode(micCtx, "pcm-content-processor", {
      numberOfInputs: tabStream ? 2 : 1,
      processorOptions: { channels: tabStream ? 2 : 1 },
    });
    node.port.onmessage = (ev) => { dgClient?.sendPcm(ev.data); };

    const micSrc = micCtx.createMediaStreamSource(micStream);
    if (tabStream) {
      const tabSrc = micCtx.createMediaStreamSource(tabStream);
      tabSrc.connect(node, 0, 0);
      micSrc.connect(node, 0, 1);
    } else {
      micSrc.connect(node, 0, 0);
    }
  } catch (e) {
    console.error("[content] Capture start failed:", e);
    update({ status: "error", answer: String((e as Error).message) });
  }
}

function stopDeepgramMic() {
  micCtx?.close().catch(() => {});
  micCtx = null;
  dgClient?.close();
  dgClient = null;
}

observeCallState(({ platform, state }) => {
  if (state === "in-call" && platform && platform !== activePlatform) {
    activePlatform = platform;
    setStatus("live");
    sendToBackground({ type: "call-started", platform }).then((reply: any) => {
      startDeepgramMic(reply?.streamId);
    });
  } else if (state !== "in-call" && activePlatform) {
    activePlatform = null;
    setStatus("idle");
    sendToBackground({ type: "call-ended" });
    stopDeepgramMic();
  }
});

installHotkey(triggerAnswer);

onMessageFromBackground((msg) => {
  if (msg.type === "answer-event") {
    const e = msg.event;
    if (e.type === "answer_delta") appendAnswerDelta(e.text);
    else if (e.type === "web_search_started") setStatus("searching");
    else if (e.type === "web_search_ended") setStatus("answering");
    else if (e.type === "complete") { archiveAnswer(recentLines[recentLines.length - 1]?.text ?? ""); }
    else if (e.type === "timeout" || e.type === "error") {
      update({ status: "live", answer: `Error: ${e.type === "error" ? e.message : "timed out"}` });
    }
  }
});
