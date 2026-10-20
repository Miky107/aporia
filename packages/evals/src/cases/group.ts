import type { EvalCase } from "./schema";

/** Groups cases by task id and rejects duplicate case ids. */
export function groupByTask(cases: readonly EvalCase[]): Map<string, EvalCase[]> {
  const seen = new Set<string>();
  const groups = new Map<string, EvalCase[]>();
  for (const evalCase of cases) {
    if (seen.has(evalCase.id)) {
      throw new Error(`Duplicate eval case id ${evalCase.id}`);
    }
    seen.add(evalCase.id);
    const group = groups.get(evalCase.task);
    if (group === undefined) {
      groups.set(evalCase.task, [evalCase]);
    } else {
      group.push(evalCase);
    }
  }
  return groups;
}
