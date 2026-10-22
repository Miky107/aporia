import { ExprError } from "./errors.js";
import { MAX_SOURCE_LENGTH } from "./limits.js";

export type TokenKind = "num" | "unit" | "ident" | "param" | "op" | "end";

export interface Token {
  readonly kind: TokenKind;
  /** Raw text; for `unit` the text between the quotes; for `param` the name without `$`. */
  readonly text: string;
  readonly pos: number;
}

/** Longest operators first so `<=` wins over `<`. */
const OPERATORS = [
  "<=",
  ">=",
  "==",
  "!=",
  "&&",
  "||",
  "<",
  ">",
  "?",
  ":",
  "+",
  "-",
  "*",
  "/",
  "%",
  "^",
  "(",
  ")",
  ",",
  "[",
  "]",
];

const NUMBER = /^([0-9]+(\.[0-9]+)?|\.[0-9]+)([eE][-+]?[0-9]+)?/;
const IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*/;
const UNIT = /^'([a-zA-Z/^0-9·%]+)'/;
const WHITESPACE = /^\s+/;

type Matcher = (rest: string) => { kind: TokenKind; text: string; length: number } | undefined;

const regexMatcher =
  (kind: TokenKind, re: RegExp, group: number, prefixLength = 0): Matcher =>
  (rest) => {
    const m = re.exec(rest);
    return m ? { kind, text: m[group] ?? "", length: m[0].length + prefixLength } : undefined;
  };

const operatorMatcher: Matcher = (rest) => {
  const op = OPERATORS.find((o) => rest.startsWith(o));
  return op === undefined ? undefined : { kind: "op", text: op, length: op.length };
};

const MATCHERS: readonly Matcher[] = [
  regexMatcher("num", NUMBER, 0),
  regexMatcher("unit", UNIT, 1),
  regexMatcher("ident", IDENT, 0),
  (rest) => {
    const m = rest.startsWith("$") ? IDENT.exec(rest.slice(1)) : null;
    return m ? { kind: "param", text: m[0], length: m[0].length + 1 } : undefined;
  },
  operatorMatcher,
];

export function tokenize(source: string): readonly Token[] {
  if (source.length > MAX_SOURCE_LENGTH) {
    throw new ExprError("syntax", `expression longer than ${String(MAX_SOURCE_LENGTH)} characters`);
  }
  const tokens: Token[] = [];
  let pos = 0;
  while (pos < source.length) {
    const rest = source.slice(pos);
    const ws = WHITESPACE.exec(rest);
    if (ws) {
      pos += ws[0].length;
      continue;
    }
    const hit = firstMatch(rest);
    if (!hit) throw new ExprError("syntax", `unexpected character '${rest.charAt(0)}'`, pos);
    tokens.push({ kind: hit.kind, text: hit.text, pos });
    pos += hit.length;
  }
  tokens.push({ kind: "end", text: "", pos: source.length });
  return tokens;
}

function firstMatch(rest: string): ReturnType<Matcher> {
  for (const matcher of MATCHERS) {
    const hit = matcher(rest);
    if (hit) return hit;
  }
  return undefined;
}
