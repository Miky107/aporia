import type { ChallengeDraft } from "@aporia/core/generated";
import { fold } from "./answer-parse.js";
import { evaluateExpr, groundedValue, leaksValue, sameValue } from "./value.js";

/**
 * The private answer key of a challenge: what a correct final result is, resolved once when the challenge is written.
 * Numbers come from the expression engine, never from the model (ADR-035 §7). The key is stored with the challenge and
 * never leaves the server: the models only ever see the outcome of comparing it (`ResultCheck`).
 */
export type AnswerKey =
  | {
      readonly kind: "numeric" | "vector";
      readonly values: readonly number[];
      readonly tolerance: number;
      readonly criteria: readonly number[];
    }
  | {
      readonly kind: "exact";
      readonly accept: readonly string[];
      readonly criteria: readonly number[];
    };

export type KeyResolution =
  | { readonly ok: true; readonly key: AnswerKey | null }
  | { readonly ok: false; readonly reason: string };

const MAX_COMPONENTS = 8;
const MAX_EXACT_LENGTH = 40;
/** An exact form shorter than this is too common a word to count as written in the problem. */
const MIN_LEAK_LENGTH = 4;

type Check = ChallengeDraft["check"];

function criteriaOf(check: Check, lookForCount: number): number[] | null {
  const unique = [...new Set(check.criteria)].sort((a, b) => a - b);
  return unique.length > 0 && unique.every((index) => index < lookForCount) ? unique : null;
}

function numbersOf(exprs: readonly string[]): number[] | string {
  const values: number[] = [];
  for (const expr of exprs) {
    const evaluated = evaluateExpr(expr);
    if (!evaluated.ok) return `check.${evaluated.reason}`;
    values.push(evaluated.value);
  }
  return values;
}

function exactAccept(values: readonly string[]): string[] {
  return values
    .map((value) => value.trim())
    .filter((value) => value.length > 0 && value.length <= MAX_EXACT_LENGTH);
}

function resolveExact(check: Check, criteria: number[]): KeyResolution {
  const accept = exactAccept(check.values);
  return accept.length > 0 && accept.length === check.values.length
    ? { ok: true, key: { kind: "exact", accept, criteria } }
    : { ok: false, reason: "check.shape" };
}

/** A number is one expression, a vector two to eight. */
const fitsShape = (kind: "numeric" | "vector", size: number): boolean =>
  kind === "numeric" ? size === 1 : size >= 2 && size <= MAX_COMPONENTS;

function resolveNumbers(
  check: Check,
  kind: "numeric" | "vector",
  criteria: number[],
): KeyResolution {
  if (!fitsShape(kind, check.values.length)) return { ok: false, reason: "check.shape" };
  const values = numbersOf(check.values);
  if (typeof values === "string") return { ok: false, reason: values };
  return { ok: true, key: { kind, values, tolerance: check.tolerance ?? 0, criteria } };
}

/** Turns the model's `check` into a key; a reason code when it cannot be one. `kind: none` is a valid key-less draft. */
export function resolveKey(check: Check, lookForCount: number): KeyResolution {
  if (check.kind === "none") return { ok: true, key: null };
  const criteria = criteriaOf(check, lookForCount);
  if (criteria === null) return { ok: false, reason: "check.criteria" };
  return check.kind === "exact"
    ? resolveExact(check, criteria)
    : resolveNumbers(check, check.kind, criteria);
}

/**
 * The key a stored challenge carries: the draft's own `check`, or, for a draft that only gave an engine-computed
 * single number, that number. Null when there is nothing to check. Assumes the draft passed `keyProblems`.
 */
export function answerKeyOf(
  draft: Pick<ChallengeDraft, "check" | "answer" | "lookFor">,
): AnswerKey | null {
  const resolved = resolveKey(draft.check, draft.lookFor.length);
  if (resolved.ok && resolved.key !== null) return resolved.key;
  const grounded = groundedValue(draft);
  return grounded.ok && grounded.value !== null
    ? { kind: "numeric", values: [grounded.value], tolerance: 0, criteria: [] }
    : null;
}

function leaksNumbers(
  problem: string,
  check: Check,
  key: { readonly values: readonly number[] },
): boolean {
  return (
    key.values.length > 0 &&
    key.values.every((value, index) => leaksValue(problem, value, check.values[index] ?? ""))
  );
}

function leaksExact(problem: string, accept: readonly string[]): boolean {
  const words = ` ${fold(problem).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return accept.some((form) => {
    const folded = fold(form)
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
    return folded.length >= MIN_LEAK_LENGTH && words.includes(` ${folded} `);
  });
}

/** The numeric key must be the value the answer claim computes: two descriptions of one result cannot disagree. */
function claimProblems(
  draft: Pick<ChallengeDraft, "answer">,
  key: { readonly kind: string; readonly values: readonly number[] },
): string[] {
  const grounded = groundedValue(draft);
  if (key.kind !== "numeric" || !grounded.ok || grounded.value === null) return [];
  return sameValue(grounded.value, key.values[0] ?? Number.NaN, 1e-9) ? [] : ["check.answer"];
}

/** Reasons the answer key cannot be used: unresolved, out of step with the answer claim, or written in the problem. */
export function keyProblems(
  draft: Pick<ChallengeDraft, "check" | "answer" | "lookFor" | "problem">,
): string[] {
  const resolved = resolveKey(draft.check, draft.lookFor.length);
  if (!resolved.ok) return [resolved.reason];
  const { key } = resolved;
  if (key === null) return [];
  if (key.kind === "exact") return leaksExact(draft.problem, key.accept) ? ["leak.value"] : [];
  return [
    ...claimProblems(draft, key),
    ...(leaksNumbers(draft.problem, draft.check, key) ? ["leak.value"] : []),
  ];
}
