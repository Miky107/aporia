import type { EvalCase } from "../cases/schema";
import type { Suite } from "./schema";

/** Whether a case belongs to the suite: matching task, and at least one of `select.tags` when any are given. */
export function belongsToSuite(suite: Suite, evalCase: EvalCase): boolean {
  const tasks = suite.select.tasks;
  const taskMatches = evalCase.task === suite.task || tasks.includes(evalCase.task);
  const { tags } = suite.select;
  return taskMatches && (tags.length === 0 || evalCase.tags.some((tag) => tags.includes(tag)));
}

/** Cases selected by a suite, in one pass over the cases. */
export function selectCases(suite: Suite, cases: readonly EvalCase[]): EvalCase[] {
  return cases.filter((evalCase) => belongsToSuite(suite, evalCase));
}

/** Coverage entries (tag prefix -> minimum) that the selected cases do not reach. */
export function coverageShortfalls(suite: Suite, selected: readonly EvalCase[]): string[] {
  return Object.entries(suite.coverage ?? {})
    .map(([prefix, minimum]) => ({ prefix, minimum, count: countWithPrefix(selected, prefix) }))
    .filter(({ count, minimum }) => count < minimum)
    .map(({ prefix, minimum, count }) => `${suite.id} coverage "${prefix}" has ${String(count)} of ${String(minimum)} cases`);
}

function countWithPrefix(cases: readonly EvalCase[], prefix: string): number {
  return cases.filter((evalCase) => evalCase.tags.some((tag) => tag.startsWith(prefix))).length;
}
