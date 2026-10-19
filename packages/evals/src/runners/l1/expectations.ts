import type { GraderId } from "../../graders/ids";
import { BoundsSchema } from "../../graders/range";

/** Reserved `expect` key holding map path -> needles for the `contains` grader. */
export const CONTAINS_KEY = "contains";

type ExpectGraderId = Exclude<GraderId, "schema">;
type Accepts = (key: string, value: unknown) => boolean;

/** Which `expect` entries each grader owns. The schema grader is routed separately. */
const ACCEPTS: Readonly<Record<ExpectGraderId, Accepts>> = {
  "field-match": (_key, value) => isScalar(value),
  "json-path-equals": (_key, value) => isScalar(value),
  range: (_key, value) => BoundsSchema.safeParse(value).success,
  contains: (key) => key === CONTAINS_KEY,
};

/** The expectation a grader compares against: the part of `expect` it owns. */
export function expectationFor(
  grader: GraderId,
  expect: Readonly<Record<string, unknown>>,
  outputSchema: Readonly<Record<string, unknown>> | undefined,
): unknown {
  if (grader === "schema") {
    return outputSchema;
  }
  if (grader === "contains") {
    return expect[CONTAINS_KEY] ?? {};
  }
  return pickEntries(expect, ACCEPTS[grader]);
}

/** Keys of `expect` that no listed grader would compare. Such keys are silently untested, so they are failures. */
export function ungradedKeys(expect: Readonly<Record<string, unknown>>, graders: readonly GraderId[]): string[] {
  const expectGraders = graders.filter(isExpectGrader);
  return Object.entries(expect)
    .filter(([key, value]) => !expectGraders.some((grader) => ACCEPTS[grader](key, value)))
    .map(([key]) => key);
}

function isExpectGrader(grader: GraderId): grader is ExpectGraderId {
  return grader !== "schema";
}

function isScalar(value: unknown): boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function pickEntries(expect: Readonly<Record<string, unknown>>, accepts: Accepts): Record<string, unknown> {
  return Object.fromEntries(Object.entries(expect).filter(([key, value]) => accepts(key, value)));
}
