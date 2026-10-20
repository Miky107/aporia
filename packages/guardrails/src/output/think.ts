// OUT-02: inline <think>…</think> reasoning never reaches visible text. Incremental, tag may span chunks.
import { defineGuard } from "../define.js";
import { flag, pass } from "../results.js";
import type { Guard } from "../types.js";

const OPEN = "<think>";
const CLOSE = "</think>";

export interface ThinkStripper {
  push(chunk: string): string;
  /** Flushes held characters; an unterminated think block is dropped. */
  finish(): string;
  readonly stripped: () => boolean;
}

/** Longest suffix of `s` that is a proper prefix of `tag` (what must be carried to the next chunk). */
function carryLength(s: string, tag: string): number {
  for (let k = Math.min(tag.length - 1, s.length); k > 0; k--) {
    if (tag.startsWith(s.slice(s.length - k))) return k;
  }
  return 0;
}

export function createThinkStripper(): ThinkStripper {
  let inThink = false;
  let carry = "";
  let stripped = false;
  return {
    stripped: () => stripped,
    push(chunk) {
      let rest = carry + chunk;
      carry = "";
      let out = "";
      for (;;) {
        const tag = inThink ? CLOSE : OPEN;
        const at = rest.indexOf(tag);
        if (at < 0) {
          const keep = carryLength(rest, tag);
          if (!inThink) out += rest.slice(0, rest.length - keep);
          else stripped = stripped || rest.length > 0;
          carry = rest.slice(rest.length - keep);
          return out;
        }
        if (!inThink) out += rest.slice(0, at);
        stripped = true;
        rest = rest.slice(at + tag.length);
        inThink = !inThink;
      }
    },
    finish() {
      const out = inThink ? "" : carry;
      carry = "";
      inThink = false;
      return out;
    },
  };
}

export const thinkStripGuard = (): Guard<string> =>
  defineGuard("OUT-02", (text) => {
    const s = createThinkStripper();
    const cleaned = s.push(text) + s.finish();
    return s.stripped() ? flag(cleaned, { reasons: ["reasoning_stripped"] }) : pass(text);
  });
