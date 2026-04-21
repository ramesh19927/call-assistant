// One-off generator — run with `pnpm tsx tests/fixtures/generate-pdf.ts` if the
// fixture ever needs regenerating. We check in the resulting file so CI is
// deterministic.
import { writeFileSync } from "node:fs";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

(async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 200]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText("hello tiny pdf world", { x: 20, y: 100, size: 14, font, color: rgb(0,0,0) });
  const bytes = await doc.save();
  writeFileSync("tests/fixtures/tiny.pdf", bytes);
})();
