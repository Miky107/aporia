import { DEPRECATED_OPERATORS } from "../graders/compare";
import { CONTAINS_KEY } from "../graders/contains";
import type { EvalCase } from "./schema";

/** One note per deprecated operator use: `max` and `min` are inclusive aliases of `lte` and `gte`. */
export function deprecationNotes(cases: readonly EvalCase[]): string[] {
  return cases.flatMap((evalCase) =>
    Object.entries(evalCase.expect)
      .filter(([key]) => key !== CONTAINS_KEY)
      .flatMap(([path, spec]) => noteEntry(evalCase.id, path, spec)),
  );
}

function noteEntry(caseId: string, path: string, spec: unknown): string[] {
  if (typeof spec !== "object" || spec === null || Array.isArray(spec)) {
    return [];
  }
  return Object.entries(DEPRECATED_OPERATORS)
    .filter(([operator]) => Object.hasOwn(spec, operator))
    .map(([operator, replacement]) => `deprecated: ${caseId} expect.${path} uses "${operator}"; use "${replacement}"`);
}
