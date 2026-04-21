import { test, expect, beforeEach } from "vitest";
import { detectZoom } from "~/content/call-detection/zoom";
import { setBody, el } from "./_dom";

beforeEach(() => setBody());

test("detects in-call on zoom.us when voip footer button is present", () => {
  Object.defineProperty(window, "location", { value: { host: "us02web.zoom.us", pathname: "/wc/1234/join" }, writable: true });
  setBody(el("button", { id: "voip-footer-btn" }));
  expect(detectZoom()).toBe("in-call");
});

test("returns 'none' on non-zoom host", () => {
  Object.defineProperty(window, "location", { value: { host: "example.com", pathname: "/" }, writable: true });
  setBody(el("button", { id: "voip-footer-btn" }));
  expect(detectZoom()).toBe("none");
});
