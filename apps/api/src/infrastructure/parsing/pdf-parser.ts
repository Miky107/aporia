import {
  getDocument,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  ParseError,
  type DocumentParser,
  type ParsedBlock,
  type ParsedDocument,
} from "../../ports/document-parser.js";
import { collapseWhitespace, finishDocument } from "./text-parser.js";

export const PDF_PARSER_VERSION = "pdf-1";
export const PDF_MAX_PAGES = 300;
export const PDF_MAX_TEXT_BYTES = 2 * 1024 * 1024;

/** Vertical distance, in PDF units, that still counts as the same text line. */
const LINE_TOLERANCE = 2;
/** Horizontal gap, in PDF units, that separates two words on one line. */
const WORD_GAP = 1;

export interface PdfParserOptions {
  readonly maxPages?: number;
  readonly maxTextBytes?: number;
}

interface PdfLimits {
  readonly maxPages: number;
  readonly maxTextBytes: number;
}

/** One entry of a page's text content: a positioned text fragment or a marked-content marker. */
type PdfItem = Awaited<ReturnType<PDFPageProxy["getTextContent"]>>["items"][number];
type PdfTextItem = Extract<PdfItem, { readonly str: string }>;

interface OpenLine {
  readonly y: number;
  endX: number;
  readonly parts: string[];
}

/**
 * Extracts text from a PDF with pdf.js, one paragraph block per text line. Runs in-process: no worker is configured.
 * Pages are numbered from one. Documents over the page cap or the text cap are rejected rather than truncated.
 */
export function createPdfParser(options: PdfParserOptions = {}): DocumentParser {
  const limits: PdfLimits = {
    maxPages: options.maxPages ?? PDF_MAX_PAGES,
    maxTextBytes: options.maxTextBytes ?? PDF_MAX_TEXT_BYTES,
  };
  return {
    kind: "pdf",
    parse: ({ bytes }) => extractPdf(bytes, limits),
  };
}

async function extractPdf(bytes: Uint8Array, limits: PdfLimits): Promise<ParsedDocument> {
  // pdf.js may transfer the buffer it is given, so it gets a copy and the caller's bytes stay intact.
  const task = getDocument({
    data: bytes.slice(),
    verbosity: 0,
    disableFontFace: true,
    useSystemFonts: false,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > limits.maxPages) {
      throw new ParseError("too-many-pages", `PDF has more than ${String(limits.maxPages)} pages`);
    }
    const blocks = await readBlocks(doc, limits.maxTextBytes);
    return finishDocument("pdf", PDF_PARSER_VERSION, blocks);
  } catch (error) {
    throw toParseError(error);
  } finally {
    await task.destroy();
  }
}

/** Reads every page in order. Stops as soon as the extracted text passes the byte cap. */
async function readBlocks(doc: PDFDocumentProxy, maxTextBytes: number): Promise<ParsedBlock[]> {
  const blocks: ParsedBlock[] = [];
  let textBytes = 0;
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    for (const text of await pageLines(page)) {
      textBytes += Buffer.byteLength(text, "utf8");
      if (textBytes > maxTextBytes)
        throw new ParseError("parse-failed", "extracted text exceeds the size limit");
      blocks.push({ kind: "paragraph", text, page: pageNumber });
    }
  }
  return blocks;
}

async function pageLines(page: PDFPageProxy): Promise<string[]> {
  try {
    const content = await page.getTextContent();
    return groupLines(content.items);
  } finally {
    page.cleanup();
  }
}

/**
 * Groups positioned text fragments into lines. Fragments join on the same baseline, with a space where the horizontal
 * gap exceeds WORD_GAP. A fragment flagged with an end-of-line marker closes its line.
 */
function groupLines(items: readonly PdfItem[]): string[] {
  const lines: string[] = [];
  let open: OpenLine | undefined;
  for (const item of items) {
    if (!("str" in item)) continue;
    const x = matrixValue(item, 4);
    const y = matrixValue(item, 5);
    if (open === undefined || Math.abs(open.y - y) > LINE_TOLERANCE) {
      pushLine(lines, open);
      open = { y, endX: x, parts: [] };
    }
    appendFragment(open, item.str, x, item.width);
    if (item.hasEOL) {
      pushLine(lines, open);
      open = undefined;
    }
  }
  pushLine(lines, open);
  return lines;
}

/** pdf.js types the text matrix as any[], so each entry is read as unknown and anything but a number counts as zero. */
function matrixValue(item: PdfTextItem, index: number): number {
  const value: unknown = item.transform[index];
  return typeof value === "number" ? value : 0;
}

function appendFragment(line: OpenLine, text: string, x: number, width: number): void {
  if (text !== "" && line.parts.length > 0 && x - line.endX > WORD_GAP) line.parts.push(" ");
  line.parts.push(text);
  line.endX = x + width;
}

function pushLine(lines: string[], line: OpenLine | undefined): void {
  if (line === undefined) return;
  const text = collapseWhitespace(line.parts.join(""));
  if (text !== "") lines.push(text);
}

function toParseError(error: unknown): ParseError {
  return error instanceof ParseError
    ? error
    : new ParseError("parse-failed", "PDF could not be parsed");
}
