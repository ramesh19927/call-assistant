import { armCaptureForTab, isSupportedCallUrl } from "./capturePermission";
import { installMessagingBridge } from "./messaging";

console.log("[call-assistant] service worker booted");

chrome.runtime.onInstalled.addListener(() => {
  console.log("[call-assistant] installed");
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined && isSupportedCallUrl(tab.url)) {
    armCaptureForTab(tab.id);
    chrome.tabs.sendMessage(tab.id, { type: "capture-armed" }).catch(() => {});
    return;
  }
  chrome.runtime.openOptionsPage();
});

installMessagingBridge();
