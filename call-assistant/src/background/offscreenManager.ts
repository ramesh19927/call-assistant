import {
  hasCaptureArmForTab,
  getCaptureArmMessage,
  normalizeCaptureErrorMessage,
} from "./capturePermission";

const OFFSCREEN_ABS_URL = new URL("../offscreen/index.html", import.meta.url).href;

function offscreenRelativeUrl(): string {
  try {
    const u = new URL(OFFSCREEN_ABS_URL);
    return u.pathname.replace(/^\//, "");
  } catch {
    return OFFSCREEN_ABS_URL;
  }
}

let started = false;

async function ensureDocument(): Promise<void> {
  const api = chrome.offscreen;
  if (!api) throw new Error("chrome.offscreen API unavailable");
  const has = await api.hasDocument?.();
  if (has) return;
  await api.createDocument({
    url: offscreenRelativeUrl(),
    reasons: [chrome.offscreen.Reason.USER_MEDIA],
    justification: "Capture tab and microphone audio for live call assistance",
  });
}

async function sendCmd(cmd: "start" | "stop", streamId?: string): Promise<void> {
  const r = await chrome.runtime.sendMessage({ type: "offscreen-cmd", cmd, streamId });
  if (r?.ok === false) throw new Error(r.error ?? "offscreen command failed");
}

export async function startCapture(tabId: number): Promise<void> {
  if (!hasCaptureArmForTab(tabId)) {
    throw new Error(getCaptureArmMessage());
  }
  await ensureDocument();
  const streamId = await new Promise<string>((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
      const err = chrome.runtime.lastError;
      if (err || !id) reject(new Error(normalizeCaptureErrorMessage(err?.message ?? "no stream id")));
      else resolve(id);
    });
  });
  await sendCmd("start", streamId);
  started = true;
}

export async function stopCapture(): Promise<void> {
  if (!started) return;
  started = false;
  try {
    await sendCmd("stop");
  } catch {}
  try {
    await chrome.offscreen.closeDocument?.();
  } catch {}
}

export function _resetForTests(): void {
  started = false;
}
