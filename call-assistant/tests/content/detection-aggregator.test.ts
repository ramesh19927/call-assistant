import { test, expect, beforeEach } from "vitest";
import { detectPlatformAndState } from "~/content/call-detection";
import { setBody, div, el } from "./_dom";

beforeEach(() => {
  setBody();
  Object.defineProperty(window, "location", { value: { host: "meet.google.com", pathname: "/" }, writable: true });
});

test("returns matching platform when a detector reports in-call", () => {
  setBody(div({ "data-meeting-code": "abc" }), el("video"));
  const r = detectPlatformAndState();
  expect(r.platform).toBe("meet");
  expect(r.state).toBe("in-call");
});

test("returns null platform when nothing matches", () => {
  setBody();
  const r = detectPlatformAndState();
  expect(r.platform).toBeNull();
  expect(r.state).toBe("none");
});
