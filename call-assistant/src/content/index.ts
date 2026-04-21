import { observeCallState } from "./call-detection";
import { installHotkey } from "./hotkey";
import { sendToBackground, onMessageFromBackground } from "./messaging";
import { setStatus, appendAnswerDelta, setTranscript, archiveAnswer, update } from "./overlay/controller";

console.log("[call-assistant] content script mounted on", location.host);

let activePlatform: string | null = null;
let pendingQuestion = "";

observeCallState(({ platform, state }) => {
  if (state === "in-call" && platform && platform !== activePlatform) {
    activePlatform = platform;
    setStatus("live");
    sendToBackground({ type: "call-started", platform });
  } else if (state !== "in-call" && activePlatform) {
    activePlatform = null;
    setStatus("idle");
    sendToBackground({ type: "call-ended" });
  }
});

installHotkey(() => sendToBackground({ type: "hotkey-pressed" }));

onMessageFromBackground((msg) => {
  if (msg.type === "transcript") {
    setTranscript(msg.text);
    if (msg.isFinal && msg.speaker === "other") pendingQuestion = msg.text;
  } else if (msg.type === "status") {
    if (msg.state !== "ready") setStatus(msg.state);
  } else if (msg.type === "answer-event") {
    const e = msg.event;
    if (e.type === "answer_delta") appendAnswerDelta(e.text);
    else if (e.type === "web_search_started") setStatus("searching");
    else if (e.type === "web_search_ended") setStatus("answering");
    else if (e.type === "complete") { archiveAnswer(pendingQuestion || "(no question)"); pendingQuestion = ""; }
    else if (e.type === "timeout" || e.type === "error") { update({ status: "error", answer: "" }); }
  }
});
