import { test, expect, beforeEach } from "vitest";
import { detectMeet } from "~/content/call-detection/meet";
import { setBody, div, el } from "./_dom";

beforeEach(() => setBody());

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
