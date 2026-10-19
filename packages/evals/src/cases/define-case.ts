import { EvalCaseSchema, type EvalCase, type EvalCaseInput } from "./schema";

/** Authoring helper for case definitions in TypeScript: validates and returns a typed EvalCase. */
export function defineCase(input: EvalCaseInput): EvalCase {
  return EvalCaseSchema.parse(input);
}
