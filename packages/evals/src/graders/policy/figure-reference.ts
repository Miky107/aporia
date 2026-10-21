import { lexiconMatcher } from "../text/lexicon-matcher";
import type { GradeContext, GradeResult } from "../types";

export const FIGURE_REFERENCE_RULE = "policy.figure_reference";

/** ADR-039 section 2: a question may point at a figure only when the reply creates one or one is already on screen. */
export const FIGURE_REFERENCE_PREFIX = "figure_reference";

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Plain split on terminal punctuation; planner replies are short and the engine splits the same way. */
const sentencesOf = (text: string): string[] =>
  text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);

const langOf = (context: GradeContext | undefined): string => {
  const lang = context?.input?.["lang"];
  return typeof lang === "string" ? lang : "en";
};

/**
 * Planner output only: a question that points at a figure ("the strips", "la gráfica") needs a scene in the same reply
 * or `input.activeFigure: true`. The engine enforces the same rule on the spoken text (speaker drop); this check keeps
 * the planner honest on live runs.
 */
export function figureReference(
  _expected: unknown,
  actual: unknown,
  context?: GradeContext,
): GradeResult {
  const say = record(actual)["say"];
  if (typeof say !== "string")
    return {
      pass: false,
      score: 0,
      details: `${FIGURE_REFERENCE_PREFIX}: output has no say`,
      ruleIds: [FIGURE_REFERENCE_RULE],
    };
  const matcher = lexiconMatcher("figure-refs", langOf(context));
  const pointing = sentencesOf(say).filter(
    (sentence) => sentence.includes("?") && matcher.tagsIn(sentence).length > 0,
  );
  if (pointing.length === 0)
    return {
      pass: true,
      score: 1,
      details: `${FIGURE_REFERENCE_PREFIX}: no question points at a figure`,
    };
  const available = context?.input?.["activeFigure"] === true || record(actual)["scene"] != null;
  if (available)
    return {
      pass: true,
      score: 1,
      details: `${FIGURE_REFERENCE_PREFIX}: a figure is on screen or created`,
    };
  return {
    pass: false,
    score: 0,
    details: `${FIGURE_REFERENCE_PREFIX}: question names a figure that is neither on screen nor created: "${pointing[0] ?? ""}"`,
    ruleIds: [FIGURE_REFERENCE_RULE],
  };
}
