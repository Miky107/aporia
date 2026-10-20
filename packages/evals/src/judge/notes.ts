import type { EvalCase } from "../cases/schema";
import type { CheckResult } from "../report/types";

/**
 * One note per case that lists `judge` but ran without a verdict from a model (fixture or replay sources).
 * Never a failure: the grader passes offline, and the note keeps the gap visible in the report.
 */
export function judgeNotes(cases: readonly EvalCase[], results: readonly CheckResult[]): string[] {
  return cases.flatMap((evalCase, index): string[] => {
    const result = results[index];
    const offline = result?.meta?.judge === undefined && result?.meta?.source !== "runtime";
    return evalCase.graders.includes("judge") && offline ? [`judge: no verdict (offline): ${evalCase.id}`] : [];
  });
}
