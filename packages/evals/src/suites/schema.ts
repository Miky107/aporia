import { z } from "zod";
import { BoundSpecSchema } from "../gates/bound";

export const GATES = ["pr", "nightly", "release"] as const;

/** Which cases belong to a suite: task in `tasks` (or the suite's own `task`), and any of `tags` when given. */
const SelectSchema = z.strictObject({
  tasks: z.array(z.string().min(1)).default([]),
  tags: z.array(z.string().min(1)).default([]),
});

const PinsSchema = z.strictObject({
  promptVersion: z.number().int().min(1).optional(),
  templateHash: z.string().min(1).optional(),
});

/** One eval suite, as written in contracts/evals/suites/<id>.yaml (see suite.schema.yaml). */
export const SuiteSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9._-]*$/, "id must be lowercase dotted segments"),
  /** Omitted for cross-task suites. */
  task: z.string().min(1).optional(),
  owner: z.string().min(1),
  critical: z.boolean(),
  gate: z.enum(GATES),
  /** Metric name -> bound: a bare number, or { op, value, tolerance? } with op in >=, <=, ==, within. */
  threshold: z.record(z.string(), BoundSpecSchema).default({}),
  /** Grader ids that must have run on at least one selected case. */
  requiredGraders: z.array(z.string().min(1)).default([]),
  pins: PinsSchema.default({}),
  /** A run selecting fewer cases fails: an empty run must never pass. */
  minCases: z.number().int().min(0).default(1),
  targetCases: z.number().int().min(0).optional(),
  select: SelectSchema.default({ tasks: [], tags: [] }),
  /** Tag prefix -> minimum number of selected cases carrying a tag with that prefix. */
  coverage: z.record(z.string(), z.number().int().min(0)).optional(),
});

export type Suite = z.infer<typeof SuiteSchema>;
