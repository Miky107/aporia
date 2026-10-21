import type { DocumentParser } from "../../ports/document-parser.js";
import type { MaterialKind } from "../../ports/materials.js";
import { createCodeParser } from "./code-parser.js";
import { createHtmlParser } from "./html-parser.js";
import { createMarkdownParser } from "./markdown-parser.js";
import { createPdfParser } from "./pdf-parser.js";
import { createTextParser } from "./text-parser.js";

/** One parser per material kind. Parsers hold no state between calls, so a single set can serve every request. */
export function createDocumentParsers(): Record<MaterialKind, DocumentParser> {
  return {
    pdf: createPdfParser(),
    html: createHtmlParser(),
    markdown: createMarkdownParser(),
    text: createTextParser(),
    code: createCodeParser(),
  };
}
