import type { GradeContext } from "../types";

const isNames = (value: unknown): value is readonly string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

/** Event names of the turn: `actual.events` (a TurnView-like output) first, then `context.meta.events`. Undefined when neither exists. */
export function eventNamesOf(actual: unknown, context: GradeContext | undefined): readonly string[] | undefined {
  const own = typeof actual === "object" && actual !== null ? (actual as Record<string, unknown>)["events"] : undefined;
  if (isNames(own)) return own;
  return context?.meta?.events;
}

export const NO_STREAM = "no event stream in actual/meta";
