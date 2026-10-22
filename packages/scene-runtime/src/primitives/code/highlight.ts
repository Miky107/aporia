import { grammarOf, type Grammar, type TokenKind } from "./grammar.js";

/** A coloured run of one line, starting at column `col` (0-based). */
export interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  readonly col: number;
}

/** O(1) A word is a keyword, a literal (painted as a number) or plain. */
function wordKind(word: string, grammar: Grammar): TokenKind {
  const key = grammar.caseless ? word.toLowerCase() : word;
  if (grammar.keywords.has(key)) return "keyword";
  return grammar.literals.has(key) ? "number" : "plain";
}

/** The non-empty match of a sticky pattern at `at`, if any. */
function matchAt(re: RegExp, text: string, at: number): string | undefined {
  re.lastIndex = at;
  const found = re.exec(text)?.[0];
  return found === "" ? undefined : found;
}

/** O(rules + token) The token that starts at `at`: the first rule that matches, else a word, else one plain character. */
function tokenAt(text: string, at: number, grammar: Grammar): { kind: TokenKind; text: string } {
  for (const { kind, re } of grammar.rules) {
    const found = matchAt(re, text, at);
    if (found !== undefined) return { kind, text: found };
  }
  const word = matchAt(grammar.word, text, at);
  if (word !== undefined) return { kind: wordKind(word, grammar), text: word };
  return { kind: "plain", text: text.charAt(at) };
}

/** Appends a run to its line, merging it with a previous run of the same kind. O(1) amortised. */
function append(line: Token[], kind: TokenKind, text: string): void {
  const last = line.at(-1);
  if (last?.kind === kind) line[line.length - 1] = { kind, text: last.text + text, col: last.col };
  else line.push({ kind, text, col: last ? last.col + last.text.length : 0 });
}

/**
 * O(|text| * rules) The coloured runs of every line. One left-to-right scan of the whole text, so a block comment or a
 * string that spans lines keeps its colour; each step consumes at least one character and no pattern backtracks past
 * the token it reads. Unknown languages read as plain text.
 */
export function highlight(source: string, lang: string): Token[][] {
  const text = source.replaceAll("\r\n", "\n");
  const grammar = grammarOf(lang);
  const lines: Token[][] = [];
  let line: Token[] = [];
  let at = 0;
  while (at < text.length) {
    const token = tokenAt(text, at, grammar);
    token.text.split("\n").forEach((piece, i) => {
      if (i > 0) {
        lines.push(line);
        line = [];
      }
      if (piece !== "") append(line, token.kind, piece);
    });
    at += token.text.length;
  }
  lines.push(line);
  return lines;
}
