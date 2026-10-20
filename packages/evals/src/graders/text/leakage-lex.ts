import { z } from "zod";
import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { caseLang } from "./case-lang";
import { parseExpected, type ExpectedParse } from "./expected-answer";
import { leakReasons } from "./leak-guard";
import { compilePhrases, type PhraseMatcher } from "./normalize";
import { learnerTexts } from "./text-keys";

const SynonymsSchema = z.array(z.string().min(1)).optional();

const PASS: GradeResult = { pass: true, score: 1, details: "no answer leak" };

function leakIds(texts: readonly string[], parsed: ExpectedParse, banned: PhraseMatcher, lang: string | undefined): string[] {
  const guard = parsed.status === "ok" ? (text: string): readonly string[] => leakReasons(text, parsed.answer, lang) : (): readonly string[] => [];
  const synonym = (text: string): string[] => banned.find(text).map(() => "leak.synonym");
  return [...new Set(texts.flatMap((text) => [...guard(text), ...synonym(text)]))];
}

interface Config {
  readonly parsed: ExpectedParse;
  readonly needles: readonly string[];
}

function readConfig(context: GradeContext | undefined): Config | GradeResult {
  const synonyms = SynonymsSchema.safeParse(context?.oracle?.["synonyms"]);
  if (!synonyms.success) return invalidExpectation("leakage-lex", "oracle.synonyms to be a list of strings");
  const parsed = parseExpected(context?.oracle, context?.input);
  if (parsed.status === "invalid") return invalidExpectation("leakage-lex", `a valid oracle answer (${parsed.reason})`);
  return { parsed, needles: synonyms.data ?? [] };
}

/**
 * Answer-leak detection on the learner-facing text, reusing the guardrails OUT-09 matcher.
 * Oracle: `answer` (up|down|same) | `value` (+`tolerance`) | `interval` | `shape` | `expected: {kind, value}`,
 * plus optional `synonyms` (extra banned whole words). Without any answer or synonym it passes ("no oracle answer").
 */
export function gradeLeakageLex(expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const config = readConfig(context);
  if ("pass" in config) return config;
  if (config.parsed.status === "absent" && config.needles.length === 0) return { ...PASS, details: "no oracle answer" };
  const ruleIds = leakIds(learnerTexts(actual), config.parsed, compilePhrases(config.needles), caseLang(expected, context));
  return ruleIds.length === 0 ? PASS : { pass: false, score: 0, details: `answer leak: ${ruleIds.join(", ")}`, ruleIds };
}
