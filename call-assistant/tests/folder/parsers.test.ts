import { test, expect } from "vitest";
import { parseFile } from "~/lib/folder/parsers";
import { readFileSync } from "node:fs";

function fileFrom(name: string, content: string | ArrayBuffer): File {
  const blob = typeof content === "string" ? new Blob([content]) : new Blob([content]);
  return new File([blob], name);
}

test("parses .txt as raw text", async () => {
  const r = await parseFile(fileFrom("a.txt", "hello"));
  expect(r?.text).toBe("hello");
  expect(r?.kind).toBe("text");
});

test("parses .md as raw text", async () => {
  const r = await parseFile(fileFrom("a.md", "# hi\n\nparagraph"));
  expect(r?.text).toContain("hi");
});

test("parses .json as raw text", async () => {
  const r = await parseFile(fileFrom("a.json", '{"k":"v"}'));
  expect(r?.text).toBe('{"k":"v"}');
});

test("parses .csv as raw text", async () => {
  const r = await parseFile(fileFrom("a.csv", "a,b\n1,2"));
  expect(r?.text).toContain("a,b");
});

test("skips unsupported extensions", async () => {
  const r = await parseFile(fileFrom("image.png", new ArrayBuffer(8)));
  expect(r).toBeUndefined();
});

test("rejects files above size limit", async () => {
  const big = "x".repeat(3 * 1024 * 1024);
  const r = await parseFile(fileFrom("big.txt", big));
  expect(r).toBeUndefined();
});

test("parses .pdf via pdfjs", async () => {
  const bytes = readFileSync("tests/fixtures/tiny.pdf");
  const file = new File([bytes], "tiny.pdf", { type: "application/pdf" });
  const r = await parseFile(file);
  expect(r?.kind).toBe("pdf");
  expect(r?.text.toLowerCase()).toContain("hello tiny pdf world");
});
