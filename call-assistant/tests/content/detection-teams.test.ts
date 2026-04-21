import { test, expect, beforeEach } from "vitest";
import { detectTeams } from "~/content/call-detection/teams";
import { setBody, div } from "./_dom";

beforeEach(() => setBody());

test("detects in-call when calling-screen tid is present", () => {
  Object.defineProperty(window, "location", { value: { host: "teams.microsoft.com", pathname: "/" }, writable: true });
  setBody(div({ "data-tid": "calling-screen" }));
  expect(detectTeams()).toBe("in-call");
});
