import type { MaterialKind } from "../../ports/materials.js";
import { MATERIAL_SNIFF_BYTES } from "./limits.js";

/** Extensions read as Markdown. */
export const MARKDOWN_EXTENSIONS = ["markdown", "md"] as const;

/** Extensions read as source code. Advisory for naming and highlighting only; content checks decide the kind first. */
export const CODE_EXTENSIONS = [
  "bash",
  "c",
  "cc",
  "cjs",
  "clj",
  "cpp",
  "cs",
  "css",
  "dart",
  "ex",
  "exs",
  "go",
  "h",
  "hpp",
  "hs",
  "java",
  "js",
  "json",
  "jsx",
  "kt",
  "kts",
  "lua",
  "mjs",
  "php",
  "pl",
  "py",
  "r",
  "rb",
  "rs",
  "scala",
  "scss",
  "sh",
  "sql",
  "svelte",
  "swift",
  "toml",
  "ts",
  "tsx",
  "vue",
  "yaml",
  "yml",
  "zsh",
] as const;

const HTML_EXTENSIONS = ["htm", "html"] as const;

const MIME_BY_KIND: Readonly<Record<MaterialKind, string>> = {
  pdf: "application/pdf",
  html: "text/html",
  markdown: "text/markdown",
  text: "text/plain",
  code: "text/plain",
};

/** "%PDF-" */
const PDF_MAGIC: readonly number[] = [0x25, 0x50, 0x44, 0x46, 0x2d];
const HTML_OPENING = /^\s*(?:<!doctype\s+html\b|<html\b)/iu;
const MARKDOWN_SET: ReadonlySet<string> = new Set<string>(MARKDOWN_EXTENSIONS);
const HTML_SET: ReadonlySet<string> = new Set<string>(HTML_EXTENSIONS);
const CODE_SET: ReadonlySet<string> = new Set<string>(CODE_EXTENSIONS);

export interface SniffInput {
  /** Leading bytes of the upload. Only the first MATERIAL_SNIFF_BYTES are examined. */
  readonly head: Uint8Array;
  readonly filename: string | undefined;
  /** Accepted so callers pass what they received. Advisory only: it never decides the kind. */
  readonly contentType: string | undefined;
}

export interface SniffedMaterial {
  readonly kind: MaterialKind;
  readonly mime: string;
}

/**
 * Decides what a material is from its leading bytes, then from its name. A PDF signature wins. Otherwise the sample must
 * be UTF-8 without NUL bytes. Undefined means the type is not supported.
 */
export function sniffMaterial(input: SniffInput): SniffedMaterial | undefined {
  const sample = input.head.subarray(0, MATERIAL_SNIFF_BYTES);
  if (hasPrefix(sample, PDF_MAGIC)) return sniffed("pdf");
  if (sample.includes(0)) return undefined;
  const text = decodeSample(sample, input.head.byteLength >= MATERIAL_SNIFF_BYTES);
  if (text === undefined) return undefined;
  return sniffed(kindOf(text, splitFilename(input.filename).extension));
}

/** Splits a file name into its stem and lowercase extension. Only the last path segment counts. */
export function splitFilename(name: string | undefined): {
  readonly stem: string;
  readonly extension: string;
} {
  const base = (name ?? "").split(/[\\/]/u).at(-1) ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return { stem: base, extension: "" };
  return { stem: base.slice(0, dot), extension: base.slice(dot + 1).toLowerCase() };
}

function sniffed(kind: MaterialKind): SniffedMaterial {
  return { kind, mime: MIME_BY_KIND[kind] };
}

function hasPrefix(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return prefix.every((byte, index) => bytes[index] === byte);
}

/** A sample cut at the sniff limit may end inside a multi-byte sequence: that tail stays pending instead of failing. */
function decodeSample(sample: Uint8Array, truncated: boolean): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(sample, { stream: truncated });
  } catch {
    return undefined;
  }
}

function kindOf(text: string, extension: string): MaterialKind {
  if (HTML_OPENING.test(text)) return "html";
  if (MARKDOWN_SET.has(extension)) return "markdown";
  if (HTML_SET.has(extension)) return "html";
  return CODE_SET.has(extension) ? "code" : "text";
}
