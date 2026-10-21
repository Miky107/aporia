import type { ParsedBlock, ParsedBlockKind, ParsedDocument } from "../../ports/document-parser.js";

/** Default size budget for one chunk, in characters. */
export const CHUNK_MAX_CHARS = 1200;

/** Block kinds that become chunks. Headings only shape section paths. */
export type ChunkKind = Exclude<ParsedBlockKind, "heading">;

export interface ChunkDraft {
  readonly ordinal: number;
  readonly sectionPath: readonly string[];
  readonly kind: ChunkKind;
  readonly page: number | null;
  readonly content: string;
}

export interface ChunkOptions {
  /** Upper bound on chunk length in characters. Non-finite values fall back to CHUNK_MAX_CHARS; below one is raised to one. */
  readonly maxChars?: number;
}

interface Section {
  readonly level: number;
  readonly title: string;
}

const WHITESPACE = /\s/;

/**
 * Splits a parsed document into retrieval chunks. Headings set the section path. Prose packs up to the size budget
 * within one section and one page. Code stays whole when it fits, and splits on lines when it does not.
 */
export function chunkDocument(doc: ParsedDocument, options: ChunkOptions = {}): ChunkDraft[] {
  const requested = options.maxChars ?? CHUNK_MAX_CHARS;
  const maxChars = Number.isFinite(requested)
    ? Math.max(1, Math.floor(requested))
    : CHUNK_MAX_CHARS;
  const builder = new ChunkBuilder(maxChars);
  for (const block of doc.blocks) builder.add(block);
  return builder.finish();
}

class ChunkBuilder {
  private readonly chunks: ChunkDraft[] = [];
  private readonly sections: Section[] = [];
  private readonly maxChars: number;
  private pending = "";
  private pendingKind: ChunkKind = "paragraph";
  private pendingPage: number | null = null;

  constructor(maxChars: number) {
    this.maxChars = maxChars;
  }

  add(block: ParsedBlock): void {
    if (block.text.trim() === "") return;
    if (block.kind === "heading") this.enterHeading(block.level ?? 1, block.text);
    else if (block.kind === "code") this.addCode(block.text, block.page ?? null);
    else this.addProse(block.kind, block.text, block.page ?? null);
  }

  finish(): ChunkDraft[] {
    this.flush();
    return this.chunks;
  }

  /** A heading closes the open chunk, then replaces every section at its depth or deeper. */
  private enterHeading(level: number, title: string): void {
    this.flush();
    const depth = this.sections.findIndex((section) => section.level >= level);
    if (depth !== -1) this.sections.splice(depth);
    this.sections.push({ level, title });
  }

  private addProse(kind: ChunkKind, text: string, page: number | null): void {
    if (this.pending !== "" && !this.joins(kind, page, text.length)) this.flush();
    if (text.length > this.maxChars) {
      this.emitAll(kind, page, splitLimited(text, this.maxChars));
      return;
    }
    if (this.pending === "") {
      this.pending = text;
      this.pendingKind = kind;
      this.pendingPage = page;
    } else {
      this.pending += `\n\n${text}`;
    }
  }

  private addCode(text: string, page: number | null): void {
    this.flush();
    this.emitAll(
      "code",
      page,
      text.length <= this.maxChars ? [text] : splitLimited(text, this.maxChars),
    );
  }

  /** True when a block of this kind and page can join the open chunk without passing the size budget. */
  private joins(kind: ChunkKind, page: number | null, length: number): boolean {
    return (
      this.pendingKind === kind &&
      this.pendingPage === page &&
      this.pending.length + "\n\n".length + length <= this.maxChars
    );
  }

  private flush(): void {
    if (this.pending === "") return;
    this.emit(this.pendingKind, this.pendingPage, this.pending);
    this.pending = "";
  }

  private emitAll(kind: ChunkKind, page: number | null, pieces: readonly string[]): void {
    for (const piece of pieces) this.emit(kind, page, piece);
  }

  private emit(kind: ChunkKind, page: number | null, content: string): void {
    this.chunks.push({
      ordinal: this.chunks.length,
      sectionPath: this.sections.map((section) => section.title),
      kind,
      page,
      content,
    });
  }
}

/**
 * Splits text into pieces of at most maxChars. Whole lines pack together while they fit. A line longer than the budget
 * wraps at whitespace. Pieces never start or end with a blank line.
 */
function splitLimited(text: string, maxChars: number): string[] {
  const pieces: string[] = [];
  let group: string[] = [];
  let length = 0;
  for (const line of text.split("\n")) {
    if (line.length > maxChars) {
      pushGroup(pieces, group);
      group = [];
      length = 0;
      for (const piece of wrapLine(line, maxChars)) pieces.push(piece);
      continue;
    }
    if (group.length > 0 && length + 1 + line.length > maxChars) {
      pushGroup(pieces, group);
      group = [];
      length = 0;
    }
    length = group.length === 0 ? line.length : length + 1 + line.length;
    group.push(line);
  }
  pushGroup(pieces, group);
  return pieces;
}

function pushGroup(pieces: string[], lines: readonly string[]): void {
  let first = 0;
  let last = lines.length;
  while (first < last && (lines[first] ?? "").trim() === "") first++;
  while (last > first && (lines[last - 1] ?? "").trim() === "") last--;
  if (first < last) pieces.push(lines.slice(first, last).join("\n"));
}

/**
 * Wraps one over-long line into pieces of at most maxChars. Each cut sits at the last whitespace inside the budget, and
 * falls back to a hard cut only when a single word is longer than the budget. Work is linear in the line length.
 */
function wrapLine(line: string, maxChars: number): string[] {
  const pieces: string[] = [];
  let start = 0;
  while (line.length - start > maxChars) {
    const cut = breakPoint(line, start, start + maxChars);
    pushTrimmed(pieces, line.slice(start, cut));
    start = skipWhitespace(line, cut);
  }
  pushTrimmed(pieces, line.slice(start));
  return pieces;
}

/** Last whitespace index in (start, limit], or limit itself when the span holds no whitespace. */
function breakPoint(line: string, start: number, limit: number): number {
  for (let index = limit; index > start; index--) {
    if (WHITESPACE.test(line.charAt(index))) return index;
  }
  return limit;
}

function skipWhitespace(line: string, from: number): number {
  let index = from;
  while (index < line.length && WHITESPACE.test(line.charAt(index))) index++;
  return index;
}

function pushTrimmed(pieces: string[], text: string): void {
  const trimmed = text.trim();
  if (trimmed !== "") pieces.push(trimmed);
}
