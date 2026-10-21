import type { ChallengeInterpretInput } from "@aporia/core/generated";
import {
  afterMarker,
  candidatesIn,
  type Candidate,
  chainResults,
  chunksOf,
  fold,
  groupsIn,
  type Reading,
} from "./answer-parse.js";
import type { AnswerKey } from "./answer-key.js";

/**
 * The deterministic check of a person's final result against the private answer key (ADR-008: a verifier, not an LLM
 * judge). It is lenient on purpose where reading is ambiguous: a wrong "differs" would send the interpreter looking for
 * a mistake in correct work, so anything that can be read as the right result is read as it.
 */
export type ResultCheck = ChallengeInterpretInput["resultCheck"];

/** An attempt with this many numbers or fewer is a short answer: every number in it may be the result. */
const SHORT_ANSWER_NUMBERS = 3;
/** Words an attempt needs to count as showing reasoning when it has no arithmetic in it. */
const REASONING_WORDS = 15;
const OPERATION = /\d\s*[=+*/×·÷^-]\s*\d/u;
const EPSILON = 1e-9;

/** A written value is the key's when it is equal within tolerance, or equal once the key is rounded as they wrote it. */
export function readingMatches(expected: number, reading: Reading, tolerance: number): boolean {
  const scale = Math.max(Math.abs(expected), 1);
  if (
    Math.abs(expected - reading.value) <= Math.max(tolerance * Math.abs(expected), EPSILON * scale)
  )
    return true;
  const rounds =
    Number.isFinite(reading.decimals) && (reading.decimals > 0 || Math.abs(expected) >= 10);
  const factor = 10 ** reading.decimals;
  return (
    rounds && Math.abs(Math.round(expected * factor) / factor - reading.value) < EPSILON * scale
  );
}

const candidateMatches = (expected: number, candidate: Candidate, tolerance: number): boolean =>
  candidate.some((reading) => readingMatches(expected, reading, tolerance));

/** The candidates are exactly the expected values, in order. */
function sameSequence(
  expected: readonly number[],
  found: readonly Candidate[],
  tolerance: number,
): boolean {
  return (
    found.length === expected.length &&
    expected.every((value, index) => candidateMatches(value, found[index] ?? [], tolerance))
  );
}

/** The expected values appear in order among the candidates, with anything in between (labels, other numbers). */
function inOrder(
  expected: readonly number[],
  found: readonly Candidate[],
  tolerance: number,
): boolean {
  let next = 0;
  for (const candidate of found) {
    const wanted = expected[next];
    if (wanted !== undefined && candidateMatches(wanted, candidate, tolerance)) next += 1;
  }
  return next === expected.length;
}

function lastChunkWithNumbers(folded: string): Candidate[] {
  for (const chunk of chunksOf(folded).reverse()) {
    const found = candidatesIn(chunk);
    if (found.length > 0) return found;
  }
  return [];
}

/** Where an attempt states one number: after its result marker, else in its last sentence, and the end of its last equality. */
function scalarPool(folded: string, all: readonly Candidate[]): Candidate[] {
  const region = afterMarker(folded);
  const stated = region === null ? [] : candidatesIn(region);
  const chain = chainResults(folded).at(-1);
  return [
    ...(stated.length > 0 ? stated : lastChunkWithNumbers(folded)),
    ...(chain === undefined ? [] : [chain]),
    ...(all.length <= SHORT_ANSWER_NUMBERS ? all : []),
  ];
}

function checkNumeric(
  key: Extract<AnswerKey, { kind: "numeric" | "vector" }>,
  folded: string,
): ResultCheck {
  const all = candidatesIn(folded);
  const expected = key.values[0];
  if (all.length === 0 || expected === undefined) return "not_found";
  return scalarPool(folded, all).some((candidate) =>
    candidateMatches(expected, candidate, key.tolerance),
  )
    ? "matches"
    : "differs";
}

/** The values appear as one bracketed group, in order among the numbers after the result marker, or as chain results. */
function vectorMatches(
  key: Extract<AnswerKey, { kind: "numeric" | "vector" }>,
  folded: string,
  listy: boolean,
): boolean {
  const { values, tolerance } = key;
  const stated = inOrder(values, candidatesIn(afterMarker(folded) ?? folded, listy), tolerance);
  return (
    stated ||
    groupsIn(folded).some((group) => sameSequence(values, group, tolerance)) ||
    inOrder(values, chainResults(folded), tolerance)
  );
}

function checkVector(
  key: Extract<AnswerKey, { kind: "numeric" | "vector" }>,
  folded: string,
): ResultCheck {
  const needed = key.values.length;
  if (candidatesIn(folded).length < needed && candidatesIn(folded, true).length < needed)
    return "not_found";
  return vectorMatches(key, folded, false) || vectorMatches(key, folded, true)
    ? "matches"
    : "differs";
}

const wordsOnly = (text: string): string =>
  ` ${fold(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** Exact results can be confirmed, never refuted: a different phrasing of the right result is not a different result. */
function checkExact(key: Extract<AnswerKey, { kind: "exact" }>, folded: string): ResultCheck {
  const text = wordsOnly(folded);
  return key.accept.some((form) => text.includes(wordsOnly(form))) ? "matches" : "not_found";
}

/**
 * Compares the final result stated in the attempt with the key. matches: it equals the key; differs: it states a result
 * and that result is not the key; not_found: no result could be read (or an exact value was not written);
 * not_checked: the problem has no key. The key's value is never part of the outcome.
 */
export function checkAnswer(key: AnswerKey | null, answer: string): ResultCheck {
  if (key === null) return "not_checked";
  const folded = fold(answer);
  if (key.kind === "exact") return checkExact(key, folded);
  return key.kind === "numeric" ? checkNumeric(key, folded) : checkVector(key, folded);
}

/** The attempt shows its steps: it has an operation between numbers, or enough words to hold a line of reasoning. */
export function workShown(answer: string): boolean {
  const folded = fold(answer);
  return (
    OPERATION.test(folded) ||
    folded.split(/\s+/u).filter((word) => word.length > 0).length >= REASONING_WORDS
  );
}
