import type { GradeContext, GradeResult } from "../types";
import { KNOWN_POLICY_IDS, POLICY_CHECKS } from "./checks";

export const POLICY_TAG_PREFIX = "policy:";

/** Policy ids a case asks for through its `policy:<id>` tags. */
export const policyIdsOf = (tags: readonly string[] | undefined): readonly string[] =>
  (tags ?? []).filter((tag) => tag.startsWith(POLICY_TAG_PREFIX)).map((tag) => tag.slice(POLICY_TAG_PREFIX.length));

function gradeOne(id: string, expected: unknown, actual: unknown, context: GradeContext | undefined): GradeResult {
  const check = POLICY_CHECKS[id];
  if (check !== undefined) return check(expected, actual, context);
  const why = KNOWN_POLICY_IDS.has(id) ? "has no automated check" : "is not declared in the policies contract";
  return { pass: false, score: 0, details: `policy ${id} ${why}`, ruleIds: [`policy.${id}.unchecked`] };
}

/** Checks the output against every policy named in the case tags: passes only when all pass. */
export function gradePolicy(expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const ids = policyIdsOf(context?.tags);
  if (ids.length === 0) return { pass: false, score: 0, details: "policy expects at least one policy:<id> tag on the case" };
  const results = ids.map((id) => gradeOne(id, expected, actual, context));
  const failing = results.filter((result) => !result.pass);
  const ruleIds = [...new Set(failing.flatMap((result) => result.ruleIds ?? []))];
  return {
    pass: failing.length === 0,
    score: results.reduce((sum, result) => sum + result.score, 0) / results.length,
    details: (failing.length === 0 ? results : failing).map((result) => result.details).join("; "),
    ...(ruleIds.length === 0 ? {} : { ruleIds }),
  };
}
