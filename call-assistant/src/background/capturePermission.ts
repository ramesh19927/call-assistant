const SUPPORTED_CALL_HOSTS = [
  "https://meet.google.com/",
  "https://teams.microsoft.com/",
];

const SUPPORTED_CALL_PATTERNS = [
  /^https:\/\/[^/]+\.zoom\.us\/wc\//,
];

const captureArmedTabs = new Set<number>();

export function armCaptureForTab(tabId: number): void {
  captureArmedTabs.add(tabId);
}

export function hasCaptureArmForTab(tabId: number): boolean {
  return captureArmedTabs.has(tabId);
}

export function clearCaptureArmForTab(tabId: number): void {
  captureArmedTabs.delete(tabId);
}

export function isSupportedCallUrl(url?: string): boolean {
  if (!url) return false;
  return SUPPORTED_CALL_HOSTS.some((prefix) => url.startsWith(prefix))
    || SUPPORTED_CALL_PATTERNS.some((pattern) => pattern.test(url));
}

export function getCaptureArmMessage(): string {
  return "Chrome requires you to click the Call Assistant extension icon in the meeting tab before tab audio capture can start. Click it once in the active call tab and the extension will retry.";
}

export function normalizeCaptureErrorMessage(message?: string): string {
  const text = message?.toLowerCase() ?? "";
  if (
    text.includes("extension has not been invoked")
    || text.includes("activetab")
    || text.includes("cannot be captured")
  ) {
    return getCaptureArmMessage();
  }
  return message ?? "Unable to start tab audio capture";
}

export function _resetCaptureArmForTests(): void {
  captureArmedTabs.clear();
}
