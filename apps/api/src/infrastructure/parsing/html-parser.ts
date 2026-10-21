import type { DocumentParser, ParsedBlock, ParsedBlockKind } from "../../ports/document-parser.js";
import {
  collapseWhitespace,
  decodeUtf8Text,
  fencedCode,
  finishDocument,
  runParser,
  trimBlankLines,
} from "./text-parser.js";

export const HTML_PARSER_VERSION = "html-1";

/** Elements whose content is never learner-visible text. Their bodies are skipped without being tokenized. */
const RAW_TEXT_TAGS = new Set(["script", "style", "noscript", "template"]);
/** Elements that open a block of their own, and the block kind their text becomes. */
const CAPTURE_KIND = new Map<string, ParsedBlockKind>([
  ["p", "paragraph"],
  ["li", "list"],
  ["td", "table"],
  ["th", "table"],
  ["pre", "code"],
]);
/** Structural elements that end the current block without changing its kind. */
const BOUNDARY_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "dd",
  "div",
  "dl",
  "dt",
  "figcaption",
  "figure",
  "footer",
  "form",
  "header",
  "hr",
  "main",
  "nav",
  "ol",
  "section",
  "table",
  "tbody",
  "tfoot",
  "thead",
  "tr",
  "ul",
]);
const NAMED_ENTITIES = new Map<string, string>([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);
/** Substituted for numeric references that name no character: zero, surrogates, or values past U+10FFFF. */
const REPLACEMENT = String.fromCharCode(0xfffd);

type Token =
  | { readonly type: "text"; readonly value: string }
  | { readonly type: "open"; readonly name: string; readonly selfClosing: boolean }
  | { readonly type: "close"; readonly name: string };

/** Decodes named and numeric character references. Anything unrecognized stays as written. */
export function decodeEntities(text: string): string {
  return text.replace(
    /&(#[xX][\da-fA-F]+|#\d+|[A-Za-z]+);/g,
    (match, body: string) => decodeEntity(body) ?? match,
  );
}

function decodeEntity(body: string): string | undefined {
  if (body.startsWith("#")) {
    const hex = body.charAt(1) === "x" || body.charAt(1) === "X";
    const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    return isUsableCodePoint(code) ? String.fromCodePoint(code) : REPLACEMENT;
  }
  return NAMED_ENTITIES.get(body);
}

function isUsableCodePoint(code: number): boolean {
  return (
    Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
  );
}

/**
 * Walks the markup once. Comments, doctypes and raw-text bodies produce no tokens, so their content never reaches the
 * block builder.
 */
function* tokenize(html: string): Generator<Token> {
  let pos = 0;
  while (pos < html.length) {
    const lt = html.indexOf("<", pos);
    const end = lt === -1 ? html.length : lt;
    if (end > pos) yield { type: "text", value: decodeEntities(html.slice(pos, end)) };
    if (lt === -1) return;
    const { token, next } = readMarkup(html, lt);
    if (token !== undefined) yield token;
    pos = next;
    if (token?.type === "open" && RAW_TEXT_TAGS.has(token.name) && !token.selfClosing) {
      pos = rawTextEnd(html, token.name, next);
    }
  }
}

/** Reads one construct that starts at a `<`. Returns the token it produces, if any, and where to resume. */
function readMarkup(html: string, lt: number): { token: Token | undefined; next: number } {
  if (html.startsWith("<!--", lt)) return { token: undefined, next: after(html, "-->", lt + 4) };
  const second = html.charAt(lt + 1);
  if (second === "!" || second === "?") return { token: undefined, next: after(html, ">", lt + 1) };
  const tag = /<(\/?)([A-Za-z][A-Za-z0-9-]*)/y;
  tag.lastIndex = lt;
  const match = tag.exec(html);
  if (match === null) return { token: { type: "text", value: "<" }, next: lt + 1 };
  const name = (match[2] ?? "").toLowerCase();
  if (match[1] === "/") return { token: { type: "close", name }, next: after(html, ">", lt + 1) };
  const close = findTagEnd(html, lt + match[0].length);
  const selfClosing = close > 0 && html.charAt(close - 1) === "/";
  return {
    token: { type: "open", name, selfClosing },
    next: close === -1 ? html.length : close + 1,
  };
}

/** Index just past the first occurrence of `needle` at or after `from`, or the end of input when it is missing. */
function after(html: string, needle: string, from: number): number {
  const found = html.indexOf(needle, from);
  return found === -1 ? html.length : found + needle.length;
}

/** Finds the `>` that closes a start tag. Quoted attribute values may contain `>`. */
function findTagEnd(html: string, from: number): number {
  let quote: string | undefined;
  for (let index = from; index < html.length; index++) {
    const char = html.charAt(index);
    if (quote !== undefined) {
      if (char === quote) quote = undefined;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === ">") {
      return index;
    }
  }
  return -1;
}

/** Index of the closing tag for a raw-text element, or the end of input when it is never closed. */
function rawTextEnd(html: string, name: string, from: number): number {
  const closing = new RegExp(`</${name}[\\s/>]`, "gi");
  closing.lastIndex = from;
  const match = closing.exec(html);
  return match === null ? html.length : match.index;
}

function headingLevel(name: string): number | undefined {
  const match = /^h([1-6])$/.exec(name);
  return match === null ? undefined : Number(match[1]);
}

/** Turns tokens into blocks. Text accumulates until a block boundary, then becomes one block of the current kind. */
class BlockBuilder {
  readonly blocks: ParsedBlock[] = [];
  private buffer: string[] = [];
  private kind: ParsedBlockKind = "paragraph";
  private level = 1;

  consume(token: Token): void {
    if (token.type === "text") this.buffer.push(token.value);
    else if (token.type === "open") this.open(token.name);
    else this.close(token.name);
  }

  finish(): ParsedBlock[] {
    this.flush();
    return this.blocks;
  }

  private open(name: string): void {
    if (name === "br") {
      this.buffer.push("\n");
      return;
    }
    const level = headingLevel(name);
    const captured = CAPTURE_KIND.get(name);
    if (level !== undefined) {
      this.flush();
      this.kind = "heading";
      this.level = level;
    } else if (captured !== undefined) {
      this.flush();
      this.kind = captured;
    } else if (BOUNDARY_TAGS.has(name)) {
      this.flush();
      this.kind = "paragraph";
    }
  }

  private close(name: string): void {
    if (headingLevel(name) !== undefined || CAPTURE_KIND.has(name) || BOUNDARY_TAGS.has(name)) {
      this.flush();
      this.kind = "paragraph";
    }
  }

  private flush(): void {
    const raw = this.buffer.join("");
    this.buffer = [];
    if (this.kind === "code") {
      const body = trimBlankLines(raw);
      if (body.trim() !== "") this.blocks.push({ kind: "code", text: fencedCode("", body) });
      return;
    }
    const text = collapseWhitespace(raw);
    if (text === "") return;
    if (this.kind === "heading") this.blocks.push({ kind: "heading", level: this.level, text });
    else this.blocks.push({ kind: this.kind, text });
  }
}

/** Parses an HTML document into blocks. Only the text of learner-visible elements is kept. */
export function parseHtml(html: string): ParsedBlock[] {
  const builder = new BlockBuilder();
  for (const token of tokenize(html)) builder.consume(token);
  return builder.finish();
}

export function createHtmlParser(): DocumentParser {
  return {
    kind: "html",
    parse: ({ bytes }) =>
      runParser(() =>
        finishDocument("html", HTML_PARSER_VERSION, parseHtml(decodeUtf8Text(bytes))),
      ),
  };
}
