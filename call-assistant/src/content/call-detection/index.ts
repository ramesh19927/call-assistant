import { detectMeet } from "./meet";
import { detectZoom } from "./zoom";
import { detectTeams } from "./teams";
import type { Platform, CallState } from "./types";

export function detectPlatformAndState(): { platform: Platform; state: CallState } {
  const m = detectMeet();
  if (m !== "none") return { platform: "meet", state: m };
  const z = detectZoom();
  if (z !== "none") return { platform: "zoom", state: z };
  const t = detectTeams();
  if (t !== "none") return { platform: "teams", state: t };
  return { platform: null, state: "none" };
}

export function observeCallState(cb: (r: { platform: Platform; state: CallState }) => void): () => void {
  let last = detectPlatformAndState();
  cb(last);
  const observer = new MutationObserver(() => {
    const cur = detectPlatformAndState();
    if (cur.platform !== last.platform || cur.state !== last.state) {
      last = cur;
      cb(cur);
    }
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-meeting-code", "data-tid"] });
  return () => observer.disconnect();
}
