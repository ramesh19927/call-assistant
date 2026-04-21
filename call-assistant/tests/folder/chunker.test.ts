import { test, expect } from "vitest";
import { chunkText } from "~/lib/folder/chunker";

test("chunkText on short input returns a single chunk", () => {
  const out = chunkText("one two three", { targetTokens: 500, overlapTokens: 100 });
  expect(out).toHaveLength(1);
  expect(out[0]!.text).toBe("one two three");
});

test("chunkText splits long input with overlap", () => {
  // ~1500 "words" (~≥2000 tokens in cl100k) to force at least 3 chunks
  const words = Array.from({ length: 1500 }, (_, i) => `w${i}`).join(" ");
  const out = chunkText(words, { targetTokens: 400, overlapTokens: 80 });
  expect(out.length).toBeGreaterThanOrEqual(3);
  // every chunk is roughly within 1.2x of target
  for (const c of out) expect(c.tokens).toBeLessThanOrEqual(500);
  // consecutive chunks share content (overlap)
  for (let i = 1; i < out.length; i++) {
    const prevText = out[i - 1]!.text;
    const nextText = out[i]!.text;
    // Check that some portion of the previous chunk appears in the next chunk (overlap)
    const prevWords = prevText.split(" ");
    const nextWords = nextText.split(" ");
    const commonWord = prevWords.find(w => nextWords.includes(w));
    expect(commonWord).toBeDefined();
  }
});

test("chunkText assigns monotonic chunk ids", () => {
  const out = chunkText("one two three four five six seven eight nine ten", { targetTokens: 3, overlapTokens: 1 });
  const ids = out.map((c) => c.id);
  const nums = ids.map((id) => Number(id.split("-").pop()));
  for (let i = 1; i < nums.length; i++) expect(nums[i]!).toBeGreaterThan(nums[i - 1]!);
});
