import { test, expect } from "vitest";
import { buildIndex, search } from "~/lib/retrieval/bm25";

const chunks = [
  { id: "1", source: "resume.md", text: "Led migration of postgres to aurora, 50M rows", tokens: 0 },
  { id: "2", source: "resume.md", text: "Built internal observability dashboards, grafana, loki", tokens: 0 },
  { id: "3", source: "jd.md",     text: "We are looking for a backend engineer with AWS experience", tokens: 0 },
];

test("search returns chunks relevant to the query ordered by score", () => {
  const idx = buildIndex(chunks);
  const hits = search(idx, "aws backend", 3);
  expect(hits[0]?.id).toBe("3");
});

test("search respects k", () => {
  const idx = buildIndex(chunks);
  expect(search(idx, "the", 2).length).toBeLessThanOrEqual(2);
});

test("search on empty query returns empty", () => {
  const idx = buildIndex(chunks);
  expect(search(idx, "", 5)).toEqual([]);
});

test("empty index returns empty results", () => {
  const idx = buildIndex([]);
  expect(search(idx, "anything", 5)).toEqual([]);
});
