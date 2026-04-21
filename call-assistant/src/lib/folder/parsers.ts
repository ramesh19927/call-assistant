export type ParsedKind = "text" | "pdf" | "docx";
export interface ParsedFile {
  kind: ParsedKind;
  text: string;
}

const TEXT_MAX = 2 * 1024 * 1024; // 2 MB
const PDF_MAX = 20 * 1024 * 1024; // 20 MB
const DOCX_MAX = 10 * 1024 * 1024; // 10 MB

const TEXT_EXT = new Set([".txt", ".md", ".markdown", ".json", ".csv"]);

function ext(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
}

export async function parseFile(file: File): Promise<ParsedFile | undefined> {
  const e = ext(file.name);
  if (TEXT_EXT.has(e)) {
    if (file.size > TEXT_MAX) return undefined;
    return { kind: "text", text: await file.text() };
  }
  if (e === ".pdf") {
    if (file.size > PDF_MAX) return undefined;
    return { kind: "pdf", text: await parsePdf(await file.arrayBuffer()) };
  }
  if (e === ".docx") {
    if (file.size > DOCX_MAX) return undefined;
    return { kind: "docx", text: await parseDocx(await file.arrayBuffer()) };
  }
  return undefined;
}

async function parsePdf(buf: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const options: any = { data: buf };

  const isTest = typeof process !== "undefined" && (process as any).env?.VITEST === "true";
  if (isTest) {
    // Vitest: use Node's file-URL resolver to load the worker module on the main thread.
    const { fileURLToPath } = await import("node:url");
    const { createRequire } = await import("node:module");
    const require = createRequire(import.meta.url);
    const workerPath = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
    (pdfjs as any).GlobalWorkerOptions.workerSrc = "file://" + workerPath;
    options.disableWorker = true;
  } else {
    // Browser: use the bundled worker asset.
    const workerUrl = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
    (pdfjs as any).GlobalWorkerOptions.workerSrc = workerUrl;
  }

  const doc = await (pdfjs as any).getDocument(options).promise;
  let out = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const text = await page.getTextContent();
    out += text.items.map((it: any) => it.str).join(" ") + "\n";
  }
  return out;
}

async function parseDocx(buf: ArrayBuffer): Promise<string> {
  const mammoth = await import("mammoth/mammoth.browser");
  const { value } = await (mammoth as any).extractRawText({ arrayBuffer: buf });
  return value as string;
}
