import { test, expect } from "vitest";
import { countTokens } from "~/lib/tokens/tokens";

test("countTokens on empty string is 0", () => {
  expect(countTokens("")).toBe(0);
});

test("countTokens on short string returns a small positive integer", () => {
  const n = countTokens("hello world");
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(5);
});

test("countTokens is monotonic under concatenation", () => {
  const a = "the quick brown fox";
  const b = "jumps over the lazy dog";
  expect(countTokens(a + " " + b)).toBeGreaterThanOrEqual(countTokens(a));
});
