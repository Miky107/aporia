import type { DocumentParser, ParsedBlock } from "../../ports/document-parser.js";
import { decodeUtf8Text, fencedCode, finishDocument, runParser } from "./text-parser.js";

export const MARKDOWN_PARSER_VERSION = "markdown-1";

/** Opening fence: three or more backticks or tildes, then an optional language word. Language is group 2. */
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\s`]*)/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const HEADING_MARK = /^ {0,3}(#{1,6})(?=[ \t]|$)/;
const LIST_ITEM = /^ {0,3}(?:[-*+]|\d{1,9}[.)])[ \t]+(.*)$/;

/** Parses CommonMark-style blocks: ATX headings, fenced code, lists, tables and paragraphs. */
export function parseMarkdown(text: string): ParsedBlock[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ParsedBlock[] = [];
  let index = 0;
  while (index < lines.length) index = consumeBlock(lines, index, blocks);
  return blocks;
}

function consumeBlock(lines: readonly string[], index: number, blocks: ParsedBlock[]): number {
  const line = lines[index] ?? "";
  if (line.trim() === "") return index + 1;
  if (FENCE_OPEN.test(line)) return readFence(lines, index, blocks);
  const heading = readHeading(line);
  if (heading !== undefined) {
    blocks.push({ kind: "heading", level: heading.level, text: heading.text });
    return index + 1;
  }
  if (isTableStart(lines, index)) return readTable(lines, index, blocks);
  if (LIST_ITEM.test(line)) return readListItem(lines, index, blocks);
  return readParagraph(lines, index, blocks);
}

function readFence(lines: readonly string[], index: number, blocks: ParsedBlock[]): number {
  const open = FENCE_OPEN.exec(lines[index] ?? "");
  const marker = open?.[1] ?? "```";
  const language = open?.[2] ?? "";
  const body: string[] = [];
  let next = index + 1;
  while (next < lines.length && !isFenceClose(lines[next] ?? "", marker)) {
    body.push(lines[next] ?? "");
    next++;
  }
  blocks.push({ kind: "code", text: fencedCode(language, body.join("\n")) });
  // Skip the closing fence. An unclosed fence runs to the end of the document, as CommonMark specifies.
  return next + 1;
}

function isFenceClose(line: string, marker: string): boolean {
  const close = FENCE_CLOSE.exec(line)?.[1];
  return (
    close !== undefined && close.charAt(0) === marker.charAt(0) && close.length >= marker.length
  );
}

/** The text drops the closing run of hashes, which is decoration and not part of the title. */
function readHeading(line: string): { level: number; text: string } | undefined {
  const mark = HEADING_MARK.exec(line);
  if (mark === null) return undefined;
  const level = (mark[1] ?? "#").length;
  let title = line.slice(mark[0].length).trim();
  let end = title.length;
  while (end > 0 && title.charAt(end - 1) === "#") end--;
  if (end < title.length && (end === 0 || title.charAt(end - 1) === " "))
    title = title.slice(0, end).trim();
  return { level, text: title };
}

/** A header row with a pipe, followed by a delimiter row that also holds a pipe. */
function isTableStart(lines: readonly string[], index: number): boolean {
  const header = lines[index] ?? "";
  return header.includes("|") && index + 1 < lines.length && isDelimiterRow(lines[index + 1] ?? "");
}

function isDelimiterRow(line: string): boolean {
  return line.includes("|") && line.includes("-") && /^[\s|:-]+$/.test(line);
}

function readTable(lines: readonly string[], index: number, blocks: ParsedBlock[]): number {
  const rows = [splitCells(lines[index] ?? "")];
  let next = index + 2;
  while (
    next < lines.length &&
    (lines[next] ?? "").trim() !== "" &&
    (lines[next] ?? "").includes("|")
  ) {
    rows.push(splitCells(lines[next] ?? ""));
    next++;
  }
  blocks.push({ kind: "table", text: rows.map((cells) => cells.join(" | ")).join("\n") });
  return next;
}

function splitCells(line: string): string[] {
  let body = line.trim();
  if (body.startsWith("|")) body = body.slice(1);
  if (body.endsWith("|") && !body.endsWith("\\|")) body = body.slice(0, -1);
  return body.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

function readListItem(lines: readonly string[], index: number, blocks: ParsedBlock[]): number {
  const first = LIST_ITEM.exec(lines[index] ?? "");
  const parts = [(first?.[1] ?? "").trim()];
  let next = index + 1;
  while (next < lines.length && isPlainLine(lines, next)) {
    parts.push((lines[next] ?? "").trim());
    next++;
  }
  blocks.push({ kind: "list", text: parts.join(" ") });
  return next;
}

function readParagraph(lines: readonly string[], index: number, blocks: ParsedBlock[]): number {
  const parts: string[] = [];
  let next = index;
  while (next < lines.length && isPlainLine(lines, next)) {
    parts.push((lines[next] ?? "").trim());
    next++;
  }
  // The caller only reaches here with a plain first line, so the loop always consumes at least one line.
  blocks.push({ kind: "paragraph", text: parts.join(" ") });
  return next;
}

/** A line that continues a paragraph or list item: not blank and not the start of another block. */
function isPlainLine(lines: readonly string[], index: number): boolean {
  const line = lines[index] ?? "";
  if (line.trim() === "") return false;
  return !(
    FENCE_OPEN.test(line) ||
    readHeading(line) !== undefined ||
    LIST_ITEM.test(line) ||
    isTableStart(lines, index)
  );
}

export function createMarkdownParser(): DocumentParser {
  return {
    kind: "markdown",
    parse: ({ bytes }) =>
      runParser(() =>
        finishDocument("markdown", MARKDOWN_PARSER_VERSION, parseMarkdown(decodeUtf8Text(bytes))),
      ),
  };
}
