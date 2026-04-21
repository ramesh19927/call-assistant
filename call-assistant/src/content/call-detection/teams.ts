import type { CallState } from "./types";

export function detectTeams(): CallState {
  if (location.host !== "teams.microsoft.com") return "none";
  if (document.querySelector('[data-tid="calling-screen"]')) return "in-call";
  return "none";
}
