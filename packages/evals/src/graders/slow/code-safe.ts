import { inspectSlowCode } from "@aporia/core";
import { SlowCodeSchema } from "@aporia/core/generated";
import type { GradeResult } from "../types";

/** Slow-layer code (slow.generate_code) through the same static gate the tutor runs before it stores a layer. */
export function gradeSlowCodeSafe(_expected: unknown, actual: unknown): GradeResult {
  const out = SlowCodeSchema.safeParse(actual);
  if (!out.success)
    return { pass: false, score: 0, details: "not slow-layer code", ruleIds: ["slow.shape"] };
  const inspection = inspectSlowCode(out.data.code);
  if (inspection.ok)
    return { pass: true, score: 1, details: "registers itself and stays inside the sandbox" };
  return {
    pass: false,
    score: 0,
    details: `slow code: ${inspection.errors.join("; ")}`,
    ruleIds: ["slow.unsafe"],
  };
}
