import type { EvalCase } from "../../cases/schema";
import { belongsToSuite } from "../../suites/select";
import type { Suite } from "../../suites/schema";

/** What a run covers. Every field is optional; empty means "everything". */
export interface Selection {
  /** Suite ids to evaluate; their selected cases are the ones run. */
  readonly suites?: readonly string[];
  /** Keep cases carrying any of these tags. */
  readonly tags?: readonly string[];
  /** Keep cases of any of these tasks. */
  readonly tasks?: readonly string[];
}

const isEmpty = (list: readonly string[] | undefined): boolean => list === undefined || list.length === 0;

/** Suites named in the selection; an unknown id is a usage error, never a silent no-op. */
export function resolveSuites(all: readonly Suite[], selection: Selection): Suite[] {
  const wanted = selection.suites ?? [];
  const unknown = wanted.filter((id) => !all.some((suite) => suite.id === id));
  if (unknown.length > 0) {
    throw new Error(`unknown suite(s): ${unknown.join(", ")}; known: ${all.map((suite) => suite.id).join(", ")}`);
  }
  return wanted.length === 0 ? [...all] : all.filter((suite) => wanted.includes(suite.id));
}

function matches(evalCase: EvalCase, suites: readonly Suite[], selection: Selection): boolean {
  const inSuite = isEmpty(selection.suites) || suites.some((suite) => belongsToSuite(suite, evalCase));
  const hasTag = isEmpty(selection.tags) || evalCase.tags.some((tag) => selection.tags?.includes(tag));
  const hasTask = isEmpty(selection.tasks) || selection.tasks?.includes(evalCase.task) === true;
  return inSuite && hasTag && hasTask;
}

export const selectedCases = (cases: readonly EvalCase[], suites: readonly Suite[], selection: Selection): EvalCase[] =>
  cases.filter((evalCase) => matches(evalCase, suites, selection));

/**
 * Suites to gate: the named ones; with no names and no tag/task filter, all of them (an empty suite then fails);
 * with only tag/task filters, the suites that still have a selected case, so a narrow run is not failed for what it skipped.
 */
export function gatedSuites(all: readonly Suite[], selected: readonly EvalCase[], selection: Selection): Suite[] {
  const named = resolveSuites(all, selection);
  const filtered = !isEmpty(selection.tags) || !isEmpty(selection.tasks);
  return isEmpty(selection.suites) && filtered ? named.filter((suite) => selected.some((c) => belongsToSuite(suite, c))) : named;
}
