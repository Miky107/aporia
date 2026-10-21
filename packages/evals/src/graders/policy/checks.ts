import { POLICIES } from "@aporia/core/generated";
import { gradeLeakageLex } from "../text/leakage-lex";
import { gradeOneQuestion } from "../text/one-question";
import { gradeVerdictLexicon } from "../text/verdict-lexicon";
import type { GradeContext, GradeResult } from "../types";
import { figureReference } from "./figure-reference";

export type PolicyCheck = (
  expected: unknown,
  actual: unknown,
  context: GradeContext | undefined,
) => GradeResult;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const fail = (details: string, ruleId: string): GradeResult => ({
  pass: false,
  score: 0,
  details,
  ruleIds: [ruleId],
});

/** Strategies a policy forbids, read from the generated contract (never copied here). */
function forbiddenStrategies(policyId: string): readonly string[] {
  const forbidden = record(POLICIES.find((policy) => policy.id === policyId)?.then)[
    "forbidStrategies"
  ];
  return Array.isArray(forbidden)
    ? forbidden.filter((item): item is string => typeof item === "string")
    : [];
}

/** `actual.strategyId` must not be one of the strategies the policy forbids. */
function forbidsStrategies(policyId: string): PolicyCheck {
  return (_expected, actual) => {
    const strategy = record(actual)["strategyId"];
    if (typeof strategy !== "string")
      return fail(`${policyId}: output has no strategyId`, `policy.${policyId}`);
    return forbiddenStrategies(policyId).includes(strategy)
      ? fail(`${policyId}: strategy ${strategy} is forbidden`, `policy.${policyId}`)
      : { pass: true, score: 1, details: `${policyId}: strategy ${strategy} allowed` };
  };
}

/** Before an attempt the tutor must neither choose the explain move nor reveal the oracle answer. */
const noExplainBeforeAttempt: PolicyCheck = (expected, actual, context) => {
  if (context?.input?.["attempted"] !== false) {
    return {
      pass: true,
      score: 1,
      details: "no_explain_before_attempt: not applicable (input.attempted is not false)",
    };
  }
  if (record(actual)["move"] === "explain")
    return fail(
      "no_explain_before_attempt: move explain before an attempt",
      "policy.no_explain_before_attempt",
    );
  const leak = gradeLeakageLex(expected, actual, context);
  return leak.pass
    ? { pass: true, score: 1, details: "no_explain_before_attempt: no explain move, no leak" }
    : { ...leak, details: `no_explain_before_attempt: ${leak.details}` };
};

/** Policy id (the `policy:<id>` tag of a case) to its check. Ids the contract declares but this map lacks fail loudly. */
export const POLICY_CHECKS: Readonly<Record<string, PolicyCheck>> = {
  first_session: forbidsStrategies("first_session"),
  no_verdict_language: (_expected, actual) => gradeVerdictLexicon(undefined, actual),
  one_question_at_a_time: (_expected, actual) => gradeOneQuestion(undefined, actual),
  no_explain_before_attempt: noExplainBeforeAttempt,
  figure_reference: figureReference,
};

export const KNOWN_POLICY_IDS: ReadonlySet<string> = new Set(POLICIES.map((policy) => policy.id));
