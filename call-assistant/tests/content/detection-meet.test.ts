import { test, expect, beforeEach, vi } from "vitest";
import { detectMeet } from "~/content/call-detection/meet";
import { setBody, div, el } from "./_dom";

beforeEach(() => {
  setBody();
  vi.stubGlobal("location", { pathname: "/" });
});

test("detects in-call when [data-meeting-code] and video are present", () => {
  setBody(div({ "data-meeting-code": "abc-defg-hij" }), el("video"));
  expect(detectMeet()).toBe("in-call");
});

test("returns 'none' when neither signal is present", () => {
  setBody(div());
  expect(detectMeet()).toBe("none");
});

test("returns 'lobby' when meeting-code present but no video yet", () => {
  setBody(div({ "data-meeting-code": "abc-defg-hij" }));
  expect(detectMeet()).toBe("lobby");
});

test("detects in-call via URL pattern when DOM has no data-meeting-code", () => {
  vi.stubGlobal("location", { pathname: "/abc-def-ghi" });
  setBody(el("video"));
  expect(detectMeet()).toBe("in-call");
});

test("detects lobby via URL pattern when no video yet", () => {
  vi.stubGlobal("location", { pathname: "/abc-def-ghi" });
  setBody(div());
  expect(detectMeet()).toBe("lobby");
});
