import { observeCallState } from "./call-detection";
import type { Platform, CallState } from "./call-detection/types";
import { installHotkey } from "./hotkey";
import { sendToBackground, onMessageFromBackground } from "./messaging";
import {
  setStatus, appendAnswerDelta, appendTranscriptLog,
  setInterimTranscript, archiveAnswer, update, registerAnswerCallback, resetOverlayState,
} from "./overlay/controller";

console.log("[call-assistant] content script mounted on", location.host);

// Rolling buffer of final transcript lines for answer context
const recentLines: Array<{ speaker: "other" | "me"; text: string }> = [];

function triggerAnswer() {
  sendToBackground({ type: "hotkey-pressed" }).catch(() => {});
}

registerAnswerCallback(triggerAnswer);

let activePlatform: string | null = null;
let detectedPlatform: Platform = null;
let detectedState: CallState = "none";

function startCall(platform: string) {
  activePlatform = platform;
  sendToBackground({ type: "call-started", platform })
    .then((reply: any) => {
      if (reply?.type === "status" && reply.state === "error") {
        activePlatform = null;
        update({ status: "error", answer: reply.message ?? "Call capture failed to start" });
        return;
      }
      recentLines.length = 0;
      resetOverlayState("live");
    })
    .catch((error) => {
      activePlatform = null;
      update({ status: "error", answer: (error as Error).message });
    });
}

observeCallState(({ platform, state }) => {
  detectedPlatform = platform;
  detectedState = state;
  if (state === "in-call" && platform && platform !== activePlatform) {
    startCall(platform);
  } else if (state !== "in-call" && activePlatform) {
    activePlatform = null;
    sendToBackground({ type: "call-ended" });
    recentLines.length = 0;
    resetOverlayState("idle");
  }
});

installHotkey(triggerAnswer);

onMessageFromBackground((msg) => {
  if (msg.type === "capture-armed") {
    if (detectedState === "in-call" && detectedPlatform && !activePlatform) {
      startCall(detectedPlatform);
    }
    return;
  }

  if (msg.type === "transcript") {
    if (msg.isFinal) {
      recentLines.push({ speaker: msg.speaker, text: msg.text });
      if (recentLines.length > 60) recentLines.shift();
      appendTranscriptLog(msg.speaker, msg.text);
    } else {
      setInterimTranscript(msg.text);
    }
    return;
  }

  if (msg.type === "answer-event") {
    const e = msg.event;
    if (e.type === "answer_delta") appendAnswerDelta(e.text);
    else if (e.type === "web_search_started") setStatus("searching");
    else if (e.type === "web_search_ended") setStatus("answering");
    else if (e.type === "complete") {
      const question = [...recentLines].reverse().find((line) => line.speaker === "other")?.text
        ?? recentLines[recentLines.length - 1]?.text
        ?? "";
      archiveAnswer(question);
    }
    else if (e.type === "timeout" || e.type === "error") {
      update({ status: "live", answer: `Error: ${e.type === "error" ? e.message : "timed out"}` });
    }
  }
});
