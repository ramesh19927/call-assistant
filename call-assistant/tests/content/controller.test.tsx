import { beforeEach, expect, test } from "vitest";
import {
  appendAnswerDelta,
  archiveAnswer,
  resetOverlayState,
  setStatus,
} from "~/content/overlay/controller";
import { getOverlayRoot, unmountOverlay } from "~/content/overlay/mount";

beforeEach(() => {
  unmountOverlay();
  document.body.innerHTML = "";
  resetOverlayState("live");
});

test("completed answers stay visible and are added to history", () => {
  appendAnswerDelta("Use event-driven boundaries and async retries.");
  archiveAnswer("How would you design the system?");

  const root = getOverlayRoot();
  expect(root?.textContent).toContain("Use event-driven boundaries and async retries.");
  expect(root?.textContent).toContain("Earlier in this call");
  expect(root?.textContent).toContain("How would you design the system?");
});

test("the next answer replaces the visible completed answer instead of appending", () => {
  appendAnswerDelta("First answer.");
  archiveAnswer("Question one?");
  appendAnswerDelta("Second answer.");

  const card = getOverlayRoot()?.querySelector(".card");
  expect(card?.textContent).toContain("Second answer.");
  expect(card?.textContent).not.toContain("First answer.");
});

test("idle empty state does not keep the overlay mounted", () => {
  setStatus("idle");
  resetOverlayState("idle");

  expect(getOverlayRoot()).toBeNull();
});
