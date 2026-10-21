import { CONTAINS_KEY } from "../../graders/contains";
import { isAbsentEntry, isEmittedEntry } from "../../graders/events/spec";
import type { ImplementedGraderId } from "../../graders/ids";
import { BoundsSchema } from "../../graders/range";
import { SPAN_LITERAL_KEY } from "../../graders/text/span-literal";

export { CONTAINS_KEY, SPAN_LITERAL_KEY };

type SpecificGraderId =
  | "field-match"
  | "range"
  | "contains"
  | "span-literal"
  | "json-path-equals"
  | "absent"
  | "event-emitted"
  | "event-absent";
type Accepts = (key: string, value: unknown) => boolean;

/** Which `expect` entries each specific grader owns. The schema grader is routed separately. */
const ACCEPTS: Readonly<Record<SpecificGraderId, Accepts>> = {
  "field-match": (_key, value) => isScalar(value),
  "json-path-equals": (_key, value) => isScalar(value),
  range: (_key, value) => BoundsSchema.safeParse(value).success,
  contains: (key) => key === CONTAINS_KEY,
  "span-literal": (key) => key === SPAN_LITERAL_KEY,
  absent: (_key, value) => isAbsentSpec(value),
  // `events` / `absent` entries about the event stream (see graders/events/spec.ts for the ownership rule).
  "event-emitted": isEmittedEntry,
  "event-absent": isAbsentEntry,
};

/**
 * The expectation a grader compares against: the part of `expect` it owns.
 * Specific graders claim their entries first; `expect` is the fallback owner of everything left,
 * so no entry is graded by `expect` and a specific grader at once. `listed` is the case's grader list.
 */
export function expectationFor(
  grader: ImplementedGraderId,
  expect: Readonly<Record<string, unknown>>,
  outputSchema: Readonly<Record<string, unknown>> | undefined,
  listed: readonly ImplementedGraderId[] = [grader],
): unknown {
  if (grader === "schema") {
    return outputSchema;
  }
  if (grader === "contains") {
    return expect[CONTAINS_KEY] ?? {};
  }
  if (grader === "span-literal") {
    return expect[SPAN_LITERAL_KEY]; // undefined means the grader's own defaults (field span, from answer)
  }
  if (grader !== "expect" && !isSpecific(grader)) {
    return undefined; // contextual graders read the oracle, the input and the meta, never `expect`
  }
  const accepts: Accepts =
    grader === "expect"
      ? (key, value) => !claimedBySpecific(key, value, listed)
      : (key, value) => ACCEPTS[grader as SpecificGraderId](key, value);
  return pickEntries(expect, accepts);
}

/** Keys of `expect` that no listed grader would compare. Such keys are silently untested, so they are failures. */
export function ungradedKeys(
  expect: Readonly<Record<string, unknown>>,
  graders: readonly ImplementedGraderId[],
): string[] {
  const hasFallback = graders.includes("expect");
  return Object.entries(expect)
    .filter(([key, value]) => !hasFallback && !claimedBySpecific(key, value, graders))
    .map(([key]) => key);
}

function claimedBySpecific(
  key: string,
  value: unknown,
  listed: readonly ImplementedGraderId[],
): boolean {
  return listed.some((grader) => isSpecific(grader) && ACCEPTS[grader](key, value));
}

function isSpecific(grader: ImplementedGraderId): grader is SpecificGraderId {
  return grader in ACCEPTS;
}

function isScalar(value: unknown): boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function isAbsentSpec(value: unknown): boolean {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return (
    keys.length === 1 &&
    keys[0] === "absent" &&
    (value as Record<string, unknown>)["absent"] === true
  );
}

function pickEntries(
  expect: Readonly<Record<string, unknown>>,
  accepts: Accepts,
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(expect).filter(([key, value]) => accepts(key, value)));
}
