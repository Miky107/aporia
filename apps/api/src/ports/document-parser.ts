import type { MaterialKind } from "./materials.js";

/**
 * Parsers emit flat blocks in reading order. Headings carry a level, and the chunker derives section paths from
 * them, so parsers never compute chunks themselves.
 */
export type ParsedBlockKind = "heading" | "paragraph" | "code" | "list" | "table";

export interface ParsedBlock {
  readonly kind: ParsedBlockKind;
  readonly text: string;
  /** Heading depth (1 to 6). Only set when kind is "heading". */
  readonly level?: number;
  /** One-based page number. Only set by page-based formats such as PDF. */
  readonly page?: number;
}

export interface ParsedDocument {
  readonly kind: MaterialKind;
  readonly blocks: readonly ParsedBlock[];
  /** Bumped when parsing output changes, so stored chunks can be re-derived later. */
  readonly parserVersion: string;
}

export interface ParseInput {
  readonly bytes: Uint8Array;
  readonly mime: string;
  /** Advisory only. Used to pick a language for code files; never trusted for type decisions. */
  readonly filename: string | undefined;
}

/** One parser per material kind. Implementations must not throw on hostile input; they throw ParseError instead. */
export interface DocumentParser {
  readonly kind: MaterialKind;
  parse(input: ParseInput): Promise<ParsedDocument>;
}

/** Raised for content that cannot be parsed. The message is safe to log but not to show learners. */
export class ParseError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "ParseError";
    this.code = code;
  }
}
