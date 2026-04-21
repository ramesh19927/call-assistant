import { test, expect, vi, afterEach } from "vitest";
import { installHotkey } from "~/content/hotkey";

let dispose: () => void = () => {};
afterEach(() => dispose());

test("fires callback on Cmd+Shift+A", () => {
  const cb = vi.fn();
  dispose = installHotkey(cb);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "A", metaKey: true, shiftKey: true }));
  expect(cb).toHaveBeenCalledOnce();
});

test("fires callback on Ctrl+Shift+A", () => {
  const cb = vi.fn();
  dispose = installHotkey(cb);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "A", ctrlKey: true, shiftKey: true }));
  expect(cb).toHaveBeenCalledOnce();
});

test("ignores plain A", () => {
  const cb = vi.fn();
  dispose = installHotkey(cb);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "A" }));
  expect(cb).not.toHaveBeenCalled();
});
