import { z } from "zod";
import type { GradeContext, GradeResult } from "../types";
import { boundPrimitives, hasA11yText, hasDerived, hasInteraction, isDegraded, type Criterion } from "./nontoy-criteria";
import { NO_SCENE, sceneSpecOf } from "./spec";

const OracleSchema = z.object({
  minPrimitives: z.number().int().positive().default(3),
  allowDegraded: z.boolean().default(false),
});

/**
 * Non-toy score: fraction of five criteria met, passing only when all hold.
 * 1. at least `oracle.minPrimitives` (default 3) primitives bound to the model; 2. an interaction or question;
 * 3. derived values (`model.derived` or a label-readout); 4. accessibility text; 5. not a degraded rung unless `oracle.allowDegraded`.
 */
export function gradeNontoy(_expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const spec = sceneSpecOf(actual);
  if (spec === undefined) return { ...NO_SCENE, ruleIds: ["scene.missing"] };
  const oracle = OracleSchema.safeParse(context?.oracle ?? {});
  if (!oracle.success) return { pass: false, score: 0, details: "nontoy expects oracle.minPrimitives (int > 0) and allowDegraded (boolean)" };
  const raw: Record<string, unknown> = { ...spec };
  const bound = boundPrimitives(raw);
  const criteria: Criterion[] = [
    { id: "bound", ok: bound >= oracle.data.minPrimitives, label: `${String(bound)} bound primitives, need ${String(oracle.data.minPrimitives)}` },
    { id: "interaction", ok: hasInteraction(raw), label: "no interaction or question" },
    { id: "derived", ok: hasDerived(raw), label: "no derived values" },
    { id: "a11y", ok: hasA11yText(actual), label: "no accessibility text" },
    { id: "rung", ok: oracle.data.allowDegraded || !isDegraded(actual), label: "scene is a degraded rung" },
  ];
  const failing = criteria.filter((c) => !c.ok);
  const score = (criteria.length - failing.length) / criteria.length;
  if (failing.length === 0) return { pass: true, score, details: `${String(criteria.length)} of ${String(criteria.length)} non-toy criteria met` };
  return { pass: false, score, details: `toy scene: ${failing.map((c) => c.label).join("; ")}`, ruleIds: failing.map((c) => `nontoy.${c.id}`) };
}
