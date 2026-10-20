// Hand-written, regex-free PII scanner (R-08 PR-02). One tokenization pass over whitespace-delimited tokens;
// multi-token candidates (phones, cards, IBANs) look ahead a constant number of tokens, so total work is O(n).
import { ibanValid, luhnValid, nationalIdValid } from "./checksums.js";

export type PiiKind = "email" | "phone" | "national_id" | "iban" | "card" | "url_query";

export interface PiiSpan {
  readonly kind: PiiKind;
  readonly start: number;
  readonly end: number;
}

interface Token {
  /** Trimmed bounds inside the source string. */
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

const TRIM = new Set(['"', "'", "(", ")", "[", "]", "{", "}", "<", ">", ",", ";", ":", "!", "?", "¿", "¡", "«", "»", "."]);
const isSpace = (c: string): boolean => c === " " || c === "\n" || c === "\t" || c === "\r";
const isDigitCode = (c: number): boolean => c >= 48 && c <= 57;

/** Advances from `i` while the character is (or is not) whitespace. */
function skipWhile(text: string, i: number, spaces: boolean): number {
  let k = i;
  while (k < text.length && isSpace(text.charAt(k)) === spaces) k++;
  return k;
}

function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < text.length) {
    i = skipWhile(text, i, true);
    const from = i;
    i = skipWhile(text, i, false);
    if (i === from) break;
    const [s, e] = trimBounds(text, from, i);
    if (e > s) out.push({ start: s, end: e, text: text.slice(s, e) });
  }
  return out;
}

/** Bounds of `text[from, to)` without leading/trailing punctuation. */
function trimBounds(text: string, from: number, to: number): [number, number] {
  let s = from;
  let e = to;
  while (s < e && TRIM.has(text.charAt(s))) s++;
  while (e > s && TRIM.has(text.charAt(e - 1))) e--;
  return [s, e];
}

function isEmail(t: string): boolean {
  const at = t.indexOf("@");
  if (at <= 0 || at !== t.lastIndexOf("@")) return false;
  const domain = t.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  return dot > 0 && dot < domain.length - 1 && !domain.includes("..") && !domain.startsWith(".");
}

function isUrlWithQuery(t: string): boolean {
  const lower = t.toLowerCase();
  const isUrl = lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("www.");
  return isUrl && t.includes("?");
}

/** Digits of a token if it is made only of digits plus inner '-' or '.' separators; "" otherwise. */
function digitsOf(t: string): string {
  let out = "";
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (isDigitCode(c)) out += t.charAt(i);
    else if (!((c === 45 || c === 46) && i > 0 && i < t.length - 1)) return "";
  }
  return out;
}

function classifyDigits(digits: string, plus: boolean): PiiKind | undefined {
  const n = digits.length;
  if (n >= 13 && n <= 19 && luhnValid(digits)) return "card";
  return phoneKind(digits, plus);
}

function phoneKind(digits: string, plus: boolean): PiiKind | undefined {
  const n = digits.length;
  if (plus) return n >= 9 && n <= 15 ? "phone" : undefined;
  const national = n === 9 && "6789".includes(digits.charAt(0));
  return national || (n === 10 && digits.charAt(0) !== "0") ? "phone" : undefined;
}

interface Match {
  readonly kind: PiiKind;
  readonly last: number;
}

const groupText = (tokens: readonly Token[], i: number, j: number, plus: boolean): string =>
  (plus && j === i ? tokens[i]?.text.slice(1) : tokens[j]?.text) ?? "";

/** Longest digit-group run starting at token `i` that validates as card or phone. */
function digitRun(tokens: readonly Token[], i: number): Match | undefined {
  const first = tokens[i];
  if (first === undefined) return undefined;
  const plus = first.text.startsWith("+");
  let digits = "";
  let best: Match | undefined;
  for (let j = i; j < tokens.length && j < i + 8; j++) {
    const g = digitsOf(groupText(tokens, i, j, plus));
    if (g.length === 0 || digits.length + g.length > 19) break;
    digits += g;
    const kind = classifyDigits(digits, plus);
    if (kind !== undefined) best = { kind, last: j };
  }
  return best;
}

/** Two letters, two check digits. */
function looksLikeIbanHead(first: string): boolean {
  const letters = first.charCodeAt(0) > 64 && first.charCodeAt(1) > 64;
  return letters && first.length >= 4 && isDigitCode(first.charCodeAt(2)) && isDigitCode(first.charCodeAt(3));
}

/** IBAN written compact or in 4-character groups. */
function ibanRun(tokens: readonly Token[], i: number): Match | undefined {
  if (!looksLikeIbanHead(tokens[i]?.text ?? "")) return undefined;
  let compact = "";
  let best: Match | undefined;
  for (let j = i; j < tokens.length && j < i + 9; j++) {
    compact += tokens[j]?.text ?? "";
    if (compact.length > 34) break;
    if (ibanValid(compact)) best = { kind: "iban", last: j };
  }
  return best;
}

function singleToken(t: Token): PiiKind | undefined {
  if (isEmail(t.text)) return "email";
  if (isUrlWithQuery(t.text)) return "url_query";
  return nationalIdValid(t.text) ? "national_id" : undefined;
}

function matchAt(tokens: readonly Token[], i: number): Match | undefined {
  const t = tokens[i];
  if (t === undefined) return undefined;
  const single = singleToken(t);
  if (single !== undefined) return { kind: single, last: i };
  return ibanRun(tokens, i) ?? digitRun(tokens, i);
}

/** Scans once; spans are non-overlapping, ordered, and restricted to `kinds`. */
export function scanPii(text: string, kinds: ReadonlySet<PiiKind>): PiiSpan[] {
  const tokens = tokenize(text);
  const spans: PiiSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const m = matchAt(tokens, i);
    const first = tokens[i];
    const last = m === undefined ? undefined : tokens[m.last];
    if (m !== undefined && first !== undefined && last !== undefined && kinds.has(m.kind)) {
      spans.push({ kind: m.kind, start: first.start, end: last.end });
      i = m.last + 1;
    } else {
      i += 1;
    }
  }
  return spans;
}

const PLACEHOLDER: Record<PiiKind, string> = {
  email: "[EMAIL]",
  phone: "[TELEFONO]",
  national_id: "[DOCUMENTO]",
  iban: "[IBAN]",
  card: "[TARJETA]",
  url_query: "[URL]",
};

export interface Redaction {
  readonly text: string;
  readonly counts: Readonly<Partial<Record<PiiKind, number>>>;
}

export function redactPii(text: string, kinds: ReadonlySet<PiiKind>): Redaction {
  const spans = scanPii(text, kinds);
  if (spans.length === 0) return { text, counts: {} };
  const parts: string[] = [];
  const counts: Partial<Record<PiiKind, number>> = {};
  let cursor = 0;
  for (const s of spans) {
    parts.push(text.slice(cursor, s.start), PLACEHOLDER[s.kind]);
    counts[s.kind] = (counts[s.kind] ?? 0) + 1;
    cursor = s.end;
  }
  parts.push(text.slice(cursor));
  return { text: parts.join(""), counts };
}
