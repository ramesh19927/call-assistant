import { observeCallState } from "./call-detection";
import { installHotkey } from "./hotkey";
import { sendToBackground } from "./messaging";

console.log("[call-assistant] content script mounted on", location.host);

let activePlatform: string | null = null;

observeCallState(({ platform, state }) => {
  if (state === "in-call" && platform && platform !== activePlatform) {
    activePlatform = platform;
    sendToBackground({ type: "call-started", platform });
  } else if (state !== "in-call" && activePlatform) {
    activePlatform = null;
    sendToBackground({ type: "call-ended" });
  }
});

installHotkey(() => sendToBackground({ type: "hotkey-pressed" }));
