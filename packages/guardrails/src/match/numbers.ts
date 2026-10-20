// Incremental numeric-literal scanner (answer-leak, OUT-09b). State is a capped token buffer: O(1) memory.
const MAX_TOKEN = 24;

export interface NumberScanner {
  /** Feeds raw text; calls `onNumber` with every candidate value of each literal that ended inside it. */
  feed(chunk: string, onNumber: (candidates: readonly number[]) => void): void;
  end(onNumber: (candidates: readonly number[]) => void): void;
}

const isDigit = (c: string): boolean => c >= "0" && c <= "9";
const isSep = (c: string): boolean => c === "." || c === ",";

/** Candidate readings of a literal: separators as decimal, as thousands, and percent as fraction. */
export function candidatesOf(token: string, percent: boolean): number[] {
  const out = new Set<number>();
  const sign = token.startsWith("-") ? -1 : 1;
  const body = sign === -1 ? token.slice(1) : token;
  const lastSep = Math.max(body.lastIndexOf("."), body.lastIndexOf(","));
  const asDecimal = lastSep < 0 ? body : `${body.slice(0, lastSep).replace(/[.,]/g, "")}.${body.slice(lastSep + 1)}`;
  const asThousands = body.replace(/[.,]/g, "");
  for (const text of [asDecimal, asThousands]) {
    const v = Number(text);
    if (Number.isFinite(v)) out.add(sign * v);
  }
  if (percent) for (const v of [...out]) out.add(v / 100);
  return [...out];
}

type Emit = (candidates: readonly number[]) => void;

export function createNumberScanner(): NumberScanner {
  let token = "";
  let overflow = false;
  /** A literal followed by one space waits for the next character: "33 %" is a percentage. */
  let held: string | undefined;
  const settle = (next: string, onNumber: Emit): boolean => {
    if (held === undefined) return false;
    const text = held;
    held = undefined;
    onNumber(candidatesOf(text, next === "%"));
    return next === "%";
  };
  const flush = (next: string, onNumber: Emit): void => {
    if (token.length > 0 && !overflow) {
      const trimmed = isSep(token.charAt(token.length - 1)) ? token.slice(0, -1) : token;
      if (trimmed.length > 0 && isDigit(trimmed.charAt(trimmed.length - 1))) {
        if (next === " ") held = trimmed;
        else onNumber(candidatesOf(trimmed, next === "%"));
      }
    }
    token = "";
    overflow = false;
  };
  const take = (ch: string, onNumber: Emit): void => {
    if (settle(ch, onNumber)) return;
    const continues = isDigit(ch) || (isSep(ch) && token.length > 0) || (ch === "-" && token.length === 0);
    if (!continues) {
      flush(ch, onNumber);
      return;
    }
    if (token.length >= MAX_TOKEN) overflow = true;
    else token += ch;
  };
  return {
    feed(chunk, onNumber) {
      for (let i = 0; i < chunk.length; i++) take(chunk.charAt(i), onNumber);
    },
    end(onNumber) {
      flush("", onNumber);
      settle("", onNumber);
    },
  };
}
