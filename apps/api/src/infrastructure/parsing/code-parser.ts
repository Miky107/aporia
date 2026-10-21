import type { DocumentParser, ParsedBlock } from "../../ports/document-parser.js";
import {
  decodeUtf8Text,
  fencedCode,
  finishDocument,
  runParser,
  trimBlankLines,
} from "./text-parser.js";

export const CODE_PARSER_VERSION = "code-1";

/** Lines per window for files without recognizable top-level declarations. */
const WINDOW_LINES = 80;

interface LanguageSpec {
  readonly language: string;
  /** Matches a top-level declaration that starts at column zero. The first capture group is the declared name. */
  readonly declaration: RegExp;
}

interface DeclarationStart {
  readonly index: number;
  readonly name: string;
}

const TYPESCRIPT =
  /^(?:export\s+(?:default\s+)?)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|class|interface)\s+([A-Za-z_$][\w$]*)/;
const PYTHON = /^(?:async\s+)?(?:def|class)\s+([A-Za-z_]\w*)/;
const GO = /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)/;
const RUST =
  /^(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:fn|struct|enum|trait|impl)\s+(?:<[^>]*>\s*)?([A-Za-z_]\w*)/;
const JAVA =
  /^(?:(?:public|private|protected|final|abstract|static|sealed|strictfp)\s+)*(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/;
const RUBY = /^(?:class|module|def)\s+([A-Za-z_][\w:.?!]*)/;
const C = /^(?:struct|enum|union)\s+([A-Za-z_]\w*)/;
const CPP = /^(?:class|struct|namespace|enum|union)\s+([A-Za-z_]\w*)/;
const CSHARP =
  /^(?:(?:public|private|internal|protected|static|sealed|abstract|partial)\s+)*(?:class|interface|struct|enum|record|namespace)\s+([A-Za-z_]\w*)/;
const SHELL = /^(?:function\s+)?([A-Za-z_][\w.-]*)\s*\(\s*\)/;
const SQL =
  /^(?:create|alter|drop)\s+(?:or\s+replace\s+)?(?:table|view|function|procedure|index|type)\s+(?:if\s+(?:not\s+)?exists\s+)?([\w."]+)/i;

const TYPESCRIPT_SPEC = { language: "typescript", declaration: TYPESCRIPT } satisfies LanguageSpec;
const JAVASCRIPT_SPEC = { language: "javascript", declaration: TYPESCRIPT } satisfies LanguageSpec;
const C_SPEC = { language: "c", declaration: C } satisfies LanguageSpec;
const CPP_SPEC = { language: "cpp", declaration: CPP } satisfies LanguageSpec;
const SHELL_SPEC = { language: "shell", declaration: SHELL } satisfies LanguageSpec;

/** File extension (lower case, without the dot) mapped to the language label and declaration pattern. */
const LANGUAGES = new Map<string, LanguageSpec>([
  ["ts", TYPESCRIPT_SPEC],
  ["tsx", TYPESCRIPT_SPEC],
  ["mts", TYPESCRIPT_SPEC],
  ["cts", TYPESCRIPT_SPEC],
  ["js", JAVASCRIPT_SPEC],
  ["jsx", JAVASCRIPT_SPEC],
  ["mjs", JAVASCRIPT_SPEC],
  ["cjs", JAVASCRIPT_SPEC],
  ["py", { language: "python", declaration: PYTHON }],
  ["go", { language: "go", declaration: GO }],
  ["rs", { language: "rust", declaration: RUST }],
  ["java", { language: "java", declaration: JAVA }],
  ["rb", { language: "ruby", declaration: RUBY }],
  ["c", C_SPEC],
  ["h", C_SPEC],
  ["cc", CPP_SPEC],
  ["cpp", CPP_SPEC],
  ["cxx", CPP_SPEC],
  ["hh", CPP_SPEC],
  ["hpp", CPP_SPEC],
  ["cs", { language: "csharp", declaration: CSHARP }],
  ["sh", SHELL_SPEC],
  ["bash", SHELL_SPEC],
  ["sql", { language: "sql", declaration: SQL }],
]);

/** The file name is advisory: its extension only selects a language label and a declaration pattern. */
function languageFor(filename: string | undefined): LanguageSpec | undefined {
  if (filename === undefined) return undefined;
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? undefined : LANGUAGES.get(filename.slice(dot + 1).toLowerCase());
}

function declarationStarts(lines: readonly string[], pattern: RegExp): DeclarationStart[] {
  const starts: DeclarationStart[] = [];
  for (const [index, line] of lines.entries()) {
    const name = pattern.exec(line)?.[1];
    if (name !== undefined) starts.push({ index, name });
  }
  return starts;
}

/** Turns a code body into one fenced code block. Blank bodies yield nothing. */
function pushCode(blocks: ParsedBlock[], language: string, lines: readonly string[]): void {
  const text = fencedCode(language, trimBlankLines(lines.join("\n")));
  if (text !== "") blocks.push({ kind: "code", text });
}

/** Each declaration becomes a level-one heading named after it, followed by its code. Preamble code comes first. */
function declarationBlocks(
  lines: readonly string[],
  starts: readonly DeclarationStart[],
  language: string,
): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  pushCode(blocks, language, lines.slice(0, starts[0]?.index ?? lines.length));
  for (const [position, start] of starts.entries()) {
    const end = starts[position + 1]?.index ?? lines.length;
    blocks.push({ kind: "heading", level: 1, text: start.name });
    pushCode(blocks, language, lines.slice(start.index, end));
  }
  return blocks;
}

/** Fixed-size windows of code, used when no declaration is recognized. */
function windowBlocks(lines: readonly string[], language: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  for (let start = 0; start < lines.length; start += WINDOW_LINES) {
    pushCode(blocks, language, lines.slice(start, start + WINDOW_LINES));
  }
  return blocks;
}

/** Splits source code into declarations when the language is known, and into line windows otherwise. */
export function parseCode(source: string, filename: string | undefined): ParsedBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const spec = languageFor(filename);
  if (spec === undefined) return windowBlocks(lines, "");
  const starts = declarationStarts(lines, spec.declaration);
  return starts.length === 0
    ? windowBlocks(lines, spec.language)
    : declarationBlocks(lines, starts, spec.language);
}

export function createCodeParser(): DocumentParser {
  return {
    kind: "code",
    parse: ({ bytes, filename }) =>
      runParser(() =>
        finishDocument("code", CODE_PARSER_VERSION, parseCode(decodeUtf8Text(bytes), filename)),
      ),
  };
}
