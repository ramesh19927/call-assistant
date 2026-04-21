import type { CallState } from "./types";

export function detectZoom(): CallState {
  if (!/zoom\.us$/.test(location.host)) return "none";
  if (document.querySelector("#voip-footer-btn")) return "in-call";
  if (/\/wc\//.test(location.pathname)) return "lobby";
  return "none";
}
