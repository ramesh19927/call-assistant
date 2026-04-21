import { installMessagingBridge } from "./messaging";

console.log("[call-assistant] service worker booted");

chrome.runtime.onInstalled.addListener(() => {
  console.log("[call-assistant] installed");
});

chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

installMessagingBridge();
