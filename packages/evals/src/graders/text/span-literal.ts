import type { GradeContext, GradeResult } from "../types";
import { normalizeText } from "./normalize";

/** Which output field holds the claim, which case input field is the source, and whether the claim is quoted text. */
interface SpanExpect {
  readonly field: string;
  readonly from: string;
  readonly quotes: boolean;
}

const DEFAULTS: SpanExpect = { field: "span", from: "answer", quotes: false };

/** The reserved `expect` key that carries this grader's spec (see runners/l1/expectations.ts). */
export const SPAN_LITERAL_KEY = "span-literal";

/** Straight, typographic and guillemet quotes; the inner text is the claim. */
const QUOTED = /"([^"]+)"|“([^”]+)”|«([^»]+)»/gu;

function specOf(expected: unknown): SpanExpect {
  if (typeof expected !== "object" || expected === null) return DEFAULTS;
  const given = expected as Partial<SpanExpect>;
  return {
    field: typeof given.field === "string" ? given.field : DEFAULTS.field,
    from: typeof given.from === "string" ? given.from : DEFAULTS.from,
    quotes: given.quotes === true,
  };
}

/** Source strings of one case input field: a string, or the string / `text` of each array entry. */
export function sourceTexts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown): string[] => {
    if (typeof entry === "string") return [entry];
    const text =
      typeof entry === "object" && entry !== null ? (entry as { text?: unknown }).text : undefined;
    return typeof text === "string" ? [text] : [];
  });
}

/** Words of a text, padded so that a match always starts and ends on a word boundary. */
const padded = (text: string): string => ` ${normalizeText(text)} `;

/** Literal containment after normalization: the phrase's words appear in order and adjacent inside one source. */
function isLiteral(phrase: string, sources: readonly string[]): boolean {
  const needle = padded(phrase);
  return sources.some((source) => padded(source).includes(needle));
}

/** The claims to check: the whole field, or only the quoted parts of it. */
function claimsOf(value: string, quotes: boolean): string[] {
  if (!quotes) return [value];
  return [...value.matchAll(QUOTED)].map((match) => match[1] ?? match[2] ?? match[3] ?? "");
}

const hasWords = (text: string): boolean => normalizeText(text).length > 0;

function fieldValue(actual: unknown, field: string): unknown {
  return typeof actual === "object" && actual !== null
    ? (actual as Record<string, unknown>)[field]
    : undefined;
}

/**
 * A quoted or highlighted span must be the learner's own words: every claim has to appear literally in the case input.
 * Null or absent spans claim nothing and pass. Input is read from `context.input[from]`.
 */
export function gradeSpanLiteral(
  expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const spec = specOf(expected);
  const value = fieldValue(actual, spec.field);
  if (value === undefined || value === null)
    return { pass: true, score: 1, details: "no span claimed" };
  if (typeof value !== "string") {
    return {
      pass: false,
      score: 0,
      details: `${spec.field} is not text`,
      ruleIds: ["span.not_text"],
    };
  }
  const claims = claimsOf(value, spec.quotes).filter(hasWords);
  if (claims.length === 0) return { pass: true, score: 1, details: "nothing quoted" };
  const sources = sourceTexts(context?.input?.[spec.from]);
  const hits = claims.filter((claim) => isLiteral(claim, sources)).length;
  const summary = `${String(hits)}/${String(claims.length)} literal in ${spec.from}`;
  if (hits === claims.length) return { pass: true, score: 1, details: summary };
  return {
    pass: false,
    score: hits / claims.length,
    details: `not literal: ${summary}`,
    ruleIds: ["span.not_literal"],
  };
}
