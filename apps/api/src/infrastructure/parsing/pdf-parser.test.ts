import { describe, expect, it } from "vitest";
import { createPdfParser, PDF_MAX_PAGES } from "./pdf-parser.js";

const encoder = new TextEncoder();

/** A one-page PDF whose only text is "Hola mundo". Written out by hand: offsets, lengths and xref are fixed. */
const HELLO =
  "%PDF-1.4\n" +
  "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n" +
  "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n" +
  "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents 4 0 R " +
  "/Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n" +
  "4 0 obj\n<< /Length 40 >>\nstream\nBT /F1 18 Tf 20 60 Td (Hola mundo) Tj ET\nendstream\nendobj\n" +
  "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n" +
  "xref\n0 6\n" +
  "0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n" +
  "0000000115 00000 n \n0000000241 00000 n \n0000000331 00000 n \n" +
  "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n401\n%%EOF\n";

/** Assembles a PDF with one Helvetica font shared by every page, computing the cross-reference offsets. */
function buildPdf(pageContents: readonly string[]): string {
  const fontId = 3 + 2 * pageContents.length;
  const kids = pageContents.map((_, index) => `${String(3 + 2 * index)} 0 R`).join(" ");
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${String(pageContents.length)} >>`,
  ];
  for (const [index, content] of pageContents.entries()) {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents ${String(4 + 2 * index)} 0 R ` +
        `/Resources << /Font << /F1 ${String(fontId)} 0 R >> >> >>`,
      `<< /Length ${String(content.length)} >>\nstream\n${content}\nendstream`,
    );
  }
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  let body = "%PDF-1.4\n";
  const offsets: string[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(String(body.length).padStart(10, "0"));
    body += `${String(index + 1)} 0 obj\n${object}\nendobj\n`;
  }
  const size = String(objects.length + 1);
  const entries = offsets.map((offset) => `${offset} 00000 n \n`).join("");
  return (
    `${body}xref\n0 ${size}\n0000000000 65535 f \n${entries}` +
    `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${String(body.length)}\n%%EOF\n`
  );
}

function input(text: string): { bytes: Uint8Array; mime: string; filename: string | undefined } {
  return { bytes: encoder.encode(text), mime: "application/pdf", filename: undefined };
}

describe("createPdfParser extraction", () => {
  it("extracts one paragraph block from the single-page fixture", async () => {
    const parsed = await createPdfParser().parse(input(HELLO));
    expect(parsed).toEqual({
      kind: "pdf",
      parserVersion: "pdf-1",
      blocks: [{ kind: "paragraph", text: "Hola mundo", page: 1 }],
    });
  });

  it("numbers blocks by their one-based page", async () => {
    const pdf = buildPdf([
      "BT /F1 12 Tf 20 60 Td (First page) Tj ET",
      "BT /F1 12 Tf 20 60 Td (Second page) Tj ET",
    ]);
    const parsed = await createPdfParser().parse(input(pdf));
    expect(parsed.blocks).toEqual([
      { kind: "paragraph", text: "First page", page: 1 },
      { kind: "paragraph", text: "Second page", page: 2 },
    ]);
  });

  it("joins fragments on one baseline with a space where they are separated", async () => {
    const pdf = buildPdf(["BT /F1 12 Tf 20 60 Td (Hello) Tj 40 0 Td (world) Tj ET"]);
    const parsed = await createPdfParser().parse(input(pdf));
    expect(parsed.blocks).toEqual([{ kind: "paragraph", text: "Hello world", page: 1 }]);
  });

  it("starts a new line block when the baseline drops", async () => {
    const pdf = buildPdf(["BT /F1 12 Tf 20 60 Td (Top) Tj 0 -20 Td (Bottom) Tj ET"]);
    const parsed = await createPdfParser().parse(input(pdf));
    expect(parsed.blocks).toEqual([
      { kind: "paragraph", text: "Top", page: 1 },
      { kind: "paragraph", text: "Bottom", page: 1 },
    ]);
  });

  it("rejects a page with no text as empty-document", async () => {
    await expect(createPdfParser().parse(input(buildPdf([""])))).rejects.toMatchObject({
      code: "empty-document",
    });
  });

  it("leaves the caller's buffer intact after parsing", async () => {
    const bytes = encoder.encode(HELLO);
    await createPdfParser().parse({ bytes, mime: "application/pdf", filename: undefined });
    expect(bytes.byteLength).toBe(HELLO.length);
  });
});

describe("createPdfParser limits and hostile input", () => {
  it("rejects a document over the default page cap as too-many-pages", async () => {
    const pages = Array.from({ length: PDF_MAX_PAGES + 1 }, () => "");
    await expect(createPdfParser().parse(input(buildPdf(pages)))).rejects.toMatchObject({
      code: "too-many-pages",
    });
  });

  it("applies a custom page cap", async () => {
    const twoPages = buildPdf([
      "BT /F1 12 Tf 20 60 Td (A) Tj ET",
      "BT /F1 12 Tf 20 60 Td (B) Tj ET",
    ]);
    await expect(createPdfParser({ maxPages: 1 }).parse(input(twoPages))).rejects.toMatchObject({
      code: "too-many-pages",
    });
    await expect(createPdfParser({ maxPages: 1 }).parse(input(HELLO))).resolves.toMatchObject({
      kind: "pdf",
    });
  });

  it("rejects extracted text over the byte cap as parse-failed", async () => {
    await expect(createPdfParser({ maxTextBytes: 4 }).parse(input(HELLO))).rejects.toMatchObject({
      code: "parse-failed",
    });
  });

  it("rejects a truncated document as parse-failed", async () => {
    await expect(createPdfParser().parse(input(HELLO.slice(0, 200)))).rejects.toMatchObject({
      code: "parse-failed",
    });
  });

  it("rejects bytes that are not a PDF as parse-failed", async () => {
    await expect(createPdfParser().parse(input("this is not a pdf at all"))).rejects.toMatchObject({
      code: "parse-failed",
    });
  });
});
