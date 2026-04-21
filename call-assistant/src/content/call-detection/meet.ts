import type { CallState } from "./types";

export function detectMeet(): CallState {
  const code = document.querySelector("[data-meeting-code]");
  const video = document.querySelector("video");
  if (code && video) return "in-call";
  if (code) return "lobby";
  return "none";
}
