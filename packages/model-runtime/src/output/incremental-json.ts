import type { JsonPointerPattern, JsonValue } from "../domain/json.js";

/** A value whose pointer matched a stream pattern and which has just closed. */
export interface ClosedValue { readonly pointer: string; readonly value: JsonValue }

export interface IncrementalJson {
  /** Feeds one fragment; each byte is examined exactly once. Returns subtrees that closed in this fragment. */
  push(chunk: string): readonly ClosedValue[];
  /** True once the input stopped being JSON (the final validation then fails and repair takes over). */
  readonly broken: boolean;
}

type Mode = "seek" | "value" | "valueOrEnd" | "keyOrEnd" | "key" | "colon" | "after" | "string" | "scalar" | "done" | "broken";
interface Frame { readonly kind: "o" | "a"; key: string; index: number }
interface Capture { readonly pointer: string; readonly depth: number; from: number; readonly parts: string[] }

interface State {
  mode: Mode;
  readonly stack: Frame[];
  strIsKey: boolean;
  strEscaped: boolean;
  strText: string;
  cap: Capture | null;
  chunk: string;
  i: number;
  out: ClosedValue[];
  readonly patterns: readonly (readonly string[])[];
  readonly lengths: ReadonlySet<number>;
}

const isWs = (ch: string): boolean => ch === " " || ch === "\n" || ch === "\r" || ch === "\t";
const isDelimiter = (ch: string): boolean => isWs(ch) || ch === "," || ch === "}" || ch === "]";
const SCALAR_START = new Set(["-", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "t", "f", "n"]);

const escapeSegment = (seg: string): string => seg.split("~").join("~0").split("/").join("~1");
const unescapeSegment = (seg: string): string => seg.split("~1").join("/").split("~0").join("~");

export function parsePattern(pattern: JsonPointerPattern): readonly string[] {
  return pattern === "" ? [] : pattern.slice(1).split("/").map(unescapeSegment);
}

function currentSegments(stack: readonly Frame[]): string[] {
  return stack.map((f) => (f.kind === "o" ? f.key : String(f.index)));
}

function matches(pattern: readonly string[], segments: readonly string[]): boolean {
  return pattern.length === segments.length && pattern.every((p, k) => p === "*" || p === segments[k]);
}

function startCapture(s: State): void {
  if (s.cap || !s.lengths.has(s.stack.length)) return;
  const segments = currentSegments(s.stack);
  if (!s.patterns.some((p) => matches(p, segments))) return;
  s.cap = { pointer: segments.map((seg) => `/${escapeSegment(seg)}`).join(""), depth: s.stack.length, from: s.i, parts: [] };
}

function finishCapture(s: State, end: number): void {
  const cap = s.cap;
  if (cap?.depth !== s.stack.length) return;
  cap.parts.push(s.chunk.slice(cap.from, end));
  s.cap = null;
  try {
    s.out.push({ pointer: cap.pointer, value: JSON.parse(cap.parts.join("")) as JsonValue });
  } catch {
    // A subtree that does not parse is simply not emitted; the final validation reports it.
  }
}

function endValue(s: State, end: number): void {
  finishCapture(s, end);
  const top = s.stack[s.stack.length - 1];
  if (!top) {
    s.mode = "done";
    return;
  }
  if (top.kind === "a") top.index += 1;
  s.mode = "after";
}

function beginValue(s: State, ch: string): void {
  startCapture(s);
  if (ch === "{" || ch === "[") {
    s.stack.push({ kind: ch === "{" ? "o" : "a", key: "", index: 0 });
    s.mode = ch === "{" ? "keyOrEnd" : "valueOrEnd";
  } else if (ch === '"') {
    openString(s, false);
  } else {
    s.mode = SCALAR_START.has(ch) ? "scalar" : "broken";
  }
}

function openString(s: State, isKey: boolean): void {
  s.mode = "string";
  s.strIsKey = isKey;
  s.strEscaped = false;
  s.strText = "";
}

function closeContainer(s: State, ch: string): void {
  const top = s.stack[s.stack.length - 1];
  if (top?.kind !== (ch === "}" ? "o" : "a")) {
    s.mode = "broken";
    return;
  }
  s.stack.pop();
  endValue(s, s.i + 1);
}

function decodeKey(raw: string): string {
  if (!raw.includes("\\")) return raw;
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return raw;
  }
}

function stepString(s: State, ch: string): void {
  if (s.strIsKey) s.strText += ch;
  if (s.strEscaped) {
    s.strEscaped = false;
  } else if (ch === "\\") {
    s.strEscaped = true;
  } else if (ch === '"') {
    closeString(s);
  }
}

function closeString(s: State): void {
  if (!s.strIsKey) {
    endValue(s, s.i + 1);
    return;
  }
  const top = s.stack[s.stack.length - 1];
  if (top) top.key = decodeKey(s.strText.slice(0, -1));
  s.mode = "colon";
}

function stepAfter(s: State, ch: string): void {
  if (isWs(ch)) return;
  const top = s.stack[s.stack.length - 1];
  if (ch === ",") s.mode = top?.kind === "o" ? "key" : "value";
  else if (ch === "}" || ch === "]") closeContainer(s, ch);
  else s.mode = "broken";
}

function stepScalar(s: State, ch: string): void {
  if (!isDelimiter(ch)) return;
  endValue(s, s.i);
  if (s.mode === "after") stepAfter(s, ch);
}

const expectOpenKey = (s: State, ch: string): void => {
  if (isWs(ch)) return;
  if (ch === '"') openString(s, true);
  else s.mode = "broken";
};

const HANDLERS: Readonly<Record<Mode, (s: State, ch: string) => void>> = {
  seek: (s, ch) => {
    if (ch === "{" || ch === "[") beginValue(s, ch);
  },
  value: (s, ch) => {
    if (!isWs(ch)) beginValue(s, ch);
  },
  valueOrEnd: (s, ch) => {
    if (isWs(ch)) return;
    if (ch === "]") closeContainer(s, ch);
    else beginValue(s, ch);
  },
  keyOrEnd: (s, ch) => {
    if (ch === "}") closeContainer(s, ch);
    else expectOpenKey(s, ch);
  },
  key: expectOpenKey,
  colon: (s, ch) => {
    if (isWs(ch)) return;
    s.mode = ch === ":" ? "value" : "broken";
  },
  after: stepAfter,
  string: stepString,
  scalar: stepScalar,
  done: () => undefined,
  broken: () => undefined,
};

export function createIncrementalJson(streamPaths: readonly JsonPointerPattern[]): IncrementalJson {
  const patterns = streamPaths.map(parsePattern);
  const s: State = {
    mode: "seek", stack: [], strIsKey: false, strEscaped: false, strText: "", cap: null, chunk: "", i: 0, out: [],
    patterns, lengths: new Set(patterns.map((p) => p.length)),
  };
  return {
    push(chunk) {
      s.chunk = chunk;
      s.out = [];
      for (s.i = 0; s.i < chunk.length; s.i++) HANDLERS[s.mode](s, chunk.charAt(s.i));
      if (s.cap) {
        s.cap.parts.push(chunk.slice(s.cap.from));
        s.cap.from = 0;
      }
      return s.out;
    },
    get broken() {
      return s.mode === "broken";
    },
  };
}
