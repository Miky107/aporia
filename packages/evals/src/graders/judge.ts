import type { GradeContext, GradeResult } from "./types";

export const JUDGE_RULE = "judge.rubric";

/**
 * Reads the verdict the judge stage stored in `context.meta.judge` (the grader stays synchronous).
 * Offline sources (fixture, replay) never call the judge: no verdict there is a pass, not a failure.
 * A runtime run without a verdict means the judge stage did not run: that fails.
 */
export function gradeJudge(_expected: unknown, _actual: unknown, context?: GradeContext): GradeResult {
  const verdict = context?.meta?.judge;
  if (verdict === undefined) {
    return context?.meta?.source === "runtime"
      ? { pass: false, score: 0, details: "judge: no verdict from the runtime judge stage", ruleIds: [JUDGE_RULE] }
      : { pass: true, score: 1, details: "judge: no verdict (offline)" };
  }
  return {
    pass: verdict.pass,
    score: verdict.score,
    details: `judge v${String(verdict.rubricVersion)}: ${verdict.rationale}`,
    ...(verdict.pass ? {} : { ruleIds: [JUDGE_RULE] }),
  };
}
