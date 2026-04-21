import { test, expect, beforeEach } from "vitest";
import { mountOverlay, unmountOverlay } from "~/content/overlay/mount";

beforeEach(() => {
  while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
});

test("mountOverlay creates a shadow-root host and root element", () => {
  const host = mountOverlay();
  expect(host.shadowRoot).toBeTruthy();
  expect(document.body.contains(host)).toBe(true);
  expect(host.shadowRoot!.getElementById("root")).toBeTruthy();
});

test("unmountOverlay removes the host", () => {
  mountOverlay();
  unmountOverlay();
  expect(document.querySelector("call-assistant-overlay")).toBeNull();
});
