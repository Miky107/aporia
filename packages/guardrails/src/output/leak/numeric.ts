// Numeric leak (R-08 §3 b): a literal within relative tolerance of the truth, unless it was given in the task.
import { createNumberScanner } from "../../match/numbers.js";
import type { ExpectedAnswer } from "../../types.js";
import type { LeakPart } from "./part.js";

const EPSILON = 1e-9;
const SAME = 1e-9;

/** Numbers that would give the answer away: the value, or both interval bounds. */
export function truthsOf(expected: ExpectedAnswer): readonly number[] {
  if (expected.kind === "value") return [expected.value];
  if (expected.kind === "interval") return [...expected.value];
  return [];
}

export function isLeakingLiteral(candidate: number, truths: readonly number[], tolerance: number, allowed: readonly number[]): boolean {
  if (allowed.some((a) => Math.abs(a - candidate) <= SAME)) return false;
  return truths.some((t) => Math.abs(candidate - t) / Math.max(Math.abs(t), EPSILON) <= tolerance);
}

export function numericPart(expected: ExpectedAnswer, relTolerance: number): LeakPart | undefined {
  const truths = truthsOf(expected);
  if (truths.length === 0) return undefined;
  const tolerance = Math.max("tolerance" in expected ? (expected.tolerance ?? 0) : 0, relTolerance);
  const allowed = expected.allowedLiterals ?? [];
  const scanner = createNumberScanner();
  let leaked = false;
  const onNumber = (cands: readonly number[]): void => {
    if (cands.some((c) => isLeakingLiteral(c, truths, tolerance, allowed))) leaked = true;
  };
  return {
    feed: (_norm, raw) => {
      scanner.feed(raw, onNumber);
      return leaked ? "numeric" : undefined;
    },
    end: () => {
      scanner.end(onNumber);
      return leaked ? "numeric" : undefined;
    },
  };
}
