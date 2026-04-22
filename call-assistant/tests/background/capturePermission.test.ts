import { expect, test, beforeEach } from "vitest";
import {
  armCaptureForTab,
  clearCaptureArmForTab,
  hasCaptureArmForTab,
  isSupportedCallUrl,
  normalizeCaptureErrorMessage,
  _resetCaptureArmForTests,
} from "~/background/capturePermission";

beforeEach(() => {
  _resetCaptureArmForTests();
});

test("tracks armed tabs", () => {
  expect(hasCaptureArmForTab(7)).toBe(false);
  armCaptureForTab(7);
  expect(hasCaptureArmForTab(7)).toBe(true);
  clearCaptureArmForTab(7);
  expect(hasCaptureArmForTab(7)).toBe(false);
});

test("recognizes supported meeting urls", () => {
  expect(isSupportedCallUrl("https://meet.google.com/abc-defg-hij")).toBe(true);
  expect(isSupportedCallUrl("https://company.zoom.us/wc/123456/join")).toBe(true);
  expect(isSupportedCallUrl("https://teams.microsoft.com/l/meetup-join/foo")).toBe(true);
  expect(isSupportedCallUrl("https://example.com")).toBe(false);
});

test("normalizes activeTab capture errors into guidance", () => {
  const message = normalizeCaptureErrorMessage("Extension has not been invoked for the current page (see activeTab permission). Chrome pages cannot be captured.");
  expect(message).toMatch(/click the call assistant extension icon/i);
});
