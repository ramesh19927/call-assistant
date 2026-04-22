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

test("Answer Last Question button calls onAnswer", () => {
  const onAnswer = vi.fn();
  render(<Overlay onAnswer={onAnswer} />);
  fireEvent.click(screen.getByRole("button", { name: /answer last question/i }));
  expect(onAnswer).toHaveBeenCalled();
});

test("transcript log shows speaker labels", () => {
  render(<Overlay transcriptLog={[
    { speaker: "other", text: "Can you explain your experience?" },
    { speaker: "me", text: "Sure, I have 5 years..." },
  ]} />);
  expect(screen.getByText(/can you explain/i)).toBeTruthy();
  expect(screen.getByText(/5 years/i)).toBeTruthy();
});
