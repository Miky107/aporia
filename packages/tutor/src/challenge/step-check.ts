import type { ResultCheck } from "./answer-check.js";
import { fold } from "./answer-parse.js";
import { evaluateExpr, sameValue } from "./value.js";

/**
 * A step the interpreter cites as wrong is only passed on when it can be wrong. An equality that evaluates the same on
 * every side is right, whatever the interpreter said of it (ADR-008: a deterministic verifier beats a reading).
 */

const STEP_MAX = 300;
/** A half percent apart still reads as the same value, so a result rounded as written is not a mistake. */
const SAME = 0.005;
const MATH_RUN = "[\\s\\d.,+\\-*/×·⋅÷^()]+";
const HEAD = new RegExp(`^${MATH_RUN}`, "u");
const TAIL = new RegExp(`${MATH_RUN}$`, "u");

const loosely = (text: string): string => fold(text).replace(/\s+/gu, " ").trim();

function valueOf(run: string | undefined): number | null {
  const expr = (run ?? "")
    .replace(/[×·⋅]/gu, "*")
    .replace(/÷/gu, "/")
    .replace(/(\d),(\d)/gu, "$1.$2")
    .trim();
  if (expr.length === 0) return null;
  const evaluated = evaluateExpr(expr);
  return evaluated.ok ? evaluated.value : null;
}

/** True only when the step is an equality chain whose every side is arithmetic and all sides have the same value. */
export function stepHolds(step: string): boolean {
  const sides = fold(step)
    .replace(/[\s.,;:!?]+$/u, "")
    .split("=");
  if (sides.length < 2) return false;
  const values = sides.map((side, index) => valueOf((index === 0 ? TAIL : HEAD).exec(side)?.[0]));
  const first = values[0];
  if (first === null || first === undefined) return false;
  return values.every((value) => value !== null && sameValue(first, value, SAME));
}

/**
 * The step of the work to ask about, from the one the interpreter cited: only when the result differs, only when it is
 * a literal part of the attempt and only when it is not a sound equality. Null otherwise.
 */
export function citedStep(
  answer: string,
  step: string | null,
  resultCheck: ResultCheck,
): string | null {
  if (resultCheck !== "differs" || step === null) return null;
  const quote = step.trim();
  if (quote.length === 0 || !loosely(answer).includes(loosely(quote))) return null;
  return stepHolds(quote) ? null : quote.slice(0, STEP_MAX);
}
