import { z } from "zod";
import { TEXT_RULES } from "@aporia/core/generated";
import { asRecord } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { learnerTexts } from "./text-keys";

export const DEFAULT_MAX_CHARS = 600;
const SENTENCE_END = /[.!?…]+/u;

const LimitsSchema = z.object({
  maxChars: z.number().int().positive().optional(),
  maxSentences: z.number().int().positive().optional(),
  maxWordsPerSentence: z.number().int().positive().optional(),
});

interface Limits {
  readonly maxChars: number;
  readonly maxSentences: number;
  readonly maxWordsPerSentence: number;
}

const DEFAULT_LIMITS: Limits = {
  maxChars: DEFAULT_MAX_CHARS,
  maxSentences: TEXT_RULES.maxSentences,
  maxWordsPerSentence: TEXT_RULES.maxWordsPerSentence,
};

function oracleLimits(oracle: GradeContext["oracle"]): Record<string, unknown> {
  const tour = asRecord(oracle?.["tour"]);
  return {
    maxChars: oracle?.["maxChars"] ?? oracle?.["maxLength"] ?? tour?.["maxLength"],
    maxSentences: oracle?.["maxSentences"],
    maxWordsPerSentence: oracle?.["maxWordsPerSentence"],
  };
}

const definedOnly = (limits: object): Partial<Limits> =>
  Object.fromEntries(Object.entries(limits).filter(([, value]: [string, unknown]) => value !== undefined));

/** Limits from `expected`, then the oracle (`maxChars`, `maxLength`, `tour.maxLength`), then policies `text`. */
function resolveLimits(expected: unknown, oracle: GradeContext["oracle"]): Limits | undefined {
  const given = LimitsSchema.safeParse({ ...oracleLimits(oracle), ...asRecord(expected) });
  return given.success ? { ...DEFAULT_LIMITS, ...definedOnly(given.data) } : undefined;
}

function sentencesOf(text: string): string[] {
  return text.split(SENTENCE_END).map((sentence) => sentence.trim()).filter((sentence) => sentence.length > 0);
}

function wordCount(sentence: string): number {
  return sentence.split(/\s+/u).filter((word) => word.length > 0).length;
}

/** Rule ids violated by one text. */
export function lengthViolations(text: string, limits: Limits): string[] {
  const sentences = sentencesOf(text);
  return [
    text.trim().length > limits.maxChars ? "length.chars" : undefined,
    sentences.length > limits.maxSentences ? "length.sentences" : undefined,
    sentences.some((sentence) => wordCount(sentence) > limits.maxWordsPerSentence) ? "length.words" : undefined,
  ].filter((id): id is string => id !== undefined);
}

/**
 * Learner-facing text must respect `maxChars` (default 600), `maxSentences` and `maxWordsPerSentence` (policies `text`).
 * Parameters: `expected` or oracle (`maxChars` | `maxLength` | `tour.maxLength`, `maxSentences`, `maxWordsPerSentence`).
 */
export function gradeMaxLength(expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const limits = resolveLimits(expected, context?.oracle);
  if (limits === undefined) {
    return { pass: false, score: 0, details: "max-length expects positive integers maxChars, maxSentences, maxWordsPerSentence" };
  }
  const texts = learnerTexts(actual);
  const ruleIds = [...new Set(texts.flatMap((text) => lengthViolations(text, limits)))];
  if (ruleIds.length === 0) return { pass: true, score: 1, details: `${String(texts.length)} text(s) within limits` };
  return { pass: false, score: 0, details: `length limits exceeded: ${ruleIds.join(", ")}`, ruleIds };
}
