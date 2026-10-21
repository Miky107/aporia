import {
  ParseError,
  type DocumentParser,
  type ParsedBlock,
  type ParsedDocument,
} from "../../ports/document-parser.js";
import type { MaterialKind } from "../../ports/materials.js";

export const TEXT_PARSER_VERSION = "text-1";

/**
 * Decodes UTF-8 text. Any NUL byte marks the input as binary and is rejected first, so binary garbage reports as
 * not-text rather than as a decoding failure. A byte order mark is stripped by the decoder.
 */
export function decodeUtf8Text(bytes: Uint8Array): string {
  if (bytes.includes(0))
    throw new ParseError("not-text", "input contains NUL bytes and is not text");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ParseError("not-utf8", "input is not valid UTF-8");
  }
}

/** Runs a synchronous parse step and turns any throw into a rejected promise, as the port expects. */
export function runParser(run: () => ParsedDocument): Promise<ParsedDocument> {
  return new Promise((resolve) => {
    resolve(run());
  });
}

/**
 * Keeps the parser output invariant: at least one non-blank block, or empty-document. Blank blocks are dropped here so
 * no parser has to repeat the check.
 */
export function finishDocument(
  kind: MaterialKind,
  parserVersion: string,
  blocks: readonly ParsedBlock[],
): ParsedDocument {
  const kept = blocks.filter((block) => block.text.trim() !== "");
  if (kept.length === 0) throw new ParseError("empty-document", "document has no text");
  return { kind, blocks: kept, parserVersion };
}

/** Collapses every run of whitespace to one space. Used for prose, never for code. */
export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Drops leading and trailing blank lines and keeps indentation, for code bodies. */
export function trimBlankLines(text: string): string {
  const lines = text.split("\n");
  let first = 0;
  let last = lines.length;
  while (first < last && (lines[first] ?? "").trim() === "") first++;
  while (last > first && (lines[last - 1] ?? "").trim() === "") last--;
  return lines.slice(first, last).join("\n");
}

/**
 * Wraps a code body in a fence that the body cannot close, and keeps the language on the opening line. A blank body
 * yields an empty string, which finishDocument drops.
 */
export function fencedCode(language: string, body: string): string {
  if (body.trim() === "") return "";
  const longest = (body.match(/`+/g) ?? []).reduce((max, run) => Math.max(max, run.length), 0);
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${language}\n${body}\n${fence}`;
}

/** Splits plain text into paragraphs on blank lines. Lines inside a paragraph keep their line breaks. */
export function splitParagraphs(text: string): string[] {
  const paragraphs: string[] = [];
  let current: string[] = [];
  const close = (): void => {
    if (current.length > 0) paragraphs.push(current.join("\n").trim());
    current = [];
  };
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (line.trim() === "") close();
    else current.push(line.trimEnd());
  }
  close();
  return paragraphs.filter((paragraph) => paragraph !== "");
}

export function createTextParser(): DocumentParser {
  return {
    kind: "text",
    parse: ({ bytes }) =>
      runParser(() => {
        const paragraphs = splitParagraphs(decodeUtf8Text(bytes));
        return finishDocument(
          "text",
          TEXT_PARSER_VERSION,
          paragraphs.map((text) => ({ kind: "paragraph", text })),
        );
      }),
  };
}
