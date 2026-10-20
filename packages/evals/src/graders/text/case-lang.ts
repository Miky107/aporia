import type { GradeContext } from "../types";

const str = (value: unknown): string | undefined => (typeof value === "string" && value.length > 0 ? value : undefined);
const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;

/**
 * The language a case is about, as declared by the case: the expectation, the oracle (`lang` or `say.lang`), then the
 * case input (`lang` or `utterance.lang`). Undefined when the case names none; callers choose their own default.
 */
export function caseLang(expected: unknown, context?: GradeContext): string | undefined {
  const oracle = context?.oracle;
  const input = context?.input;
  const declared = [
    field(expected, "lang"),
    oracle?.["lang"],
    field(oracle?.["say"], "lang"),
    input?.["lang"],
    field(input?.["utterance"], "lang"),
  ];
  return declared.map(str).find((lang) => lang !== undefined);
}
