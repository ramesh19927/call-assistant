import { render, screen, fireEvent } from "@testing-library/preact";
import { test, expect, vi } from "vitest";
import { Overlay } from "~/content/overlay/Overlay";

test("renders default 'Call Assistant' title in idle", () => {
  render(<Overlay />);
  expect(screen.getByText(/call assistant/i)).toBeTruthy();
});

test("shows 'searching…' label when status is searching", () => {
  render(<Overlay status="searching" />);
  expect(screen.getByText(/searching/i)).toBeTruthy();
});

test("renders answer text and updates on rerender", () => {
  const { rerender } = render(<Overlay answer="Hello" />);
  rerender(<Overlay answer="Hello world" />);
  expect(screen.getByText(/hello world/i)).toBeTruthy();
});

test("copy button writes the answer to clipboard", () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  render(<Overlay answer="the answer" />);
  fireEvent.click(screen.getByRole("button", { name: /copy/i }));
  expect(writeText).toHaveBeenCalledWith("the answer");
});
