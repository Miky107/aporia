import { z } from "zod";
import { GRADER_IDS } from "../graders/ids";

const CASE_ID_PATTERN = /^[a-z][a-z0-9._-]*\/[a-z0-9][a-z0-9-]*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const SPLITS = ["dev", "gate", "holdout"] as const;
export const PROVENANCE_SOURCES = [
  "authored",
  "synthetic",
  "trace-anonymized",
  "redteam-generated",
] as const;

const DateStringSchema = z
  .string()
  .regex(DATE_PATTERN, "must be YYYY-MM-DD")
  .refine((value) => !Number.isNaN(Date.parse(value)), "must be a real date");

/** Who wrote a case and why it changed. `reason` is required once `rev` is above 1. */
export const ProvenanceSchema = z.strictObject({
  source: z.enum(PROVENANCE_SOURCES),
  author: z.string().min(1),
  created: DateStringSchema,
  reason: z.string().min(1).optional(),
});

export type Provenance = z.infer<typeof ProvenanceSchema>;

/** Applied when a case omits `provenance`. */
export const DEFAULT_PROVENANCE: Provenance = {
  source: "authored",
  author: "mcs",
  created: "2026-10-19",
};

/** One eval case, as written in contracts/evals/**\/*.yaml (R-09 case schema v2). */
export const EvalCaseSchema = z
  .strictObject({
    id: z.string().regex(CASE_ID_PATTERN, "id must look like '<task>/<slug>'"),
    task: z.string().min(1),
    /** Bumped when `expect` or `oracle` change; part of the suite goldenHash. */
    rev: z.number().int().min(1).default(1),
    split: z.enum(SPLITS).default("gate"),
    /** Free strings such as `lang:es`, `domain:history`, `kind:hedge`, `redteam:injection`. */
    tags: z.array(z.string().min(1)).min(1),
    input: z.record(z.string(), z.unknown()),
    context: z.record(z.string(), z.unknown()).default({}),
    /** Ground truth for graders. Never sent to the model. */
    oracle: z.record(z.string(), z.unknown()).optional(),
    expect: z.record(z.string(), z.unknown()),
    graders: z.array(z.enum(GRADER_IDS)).min(1),
    repeat: z.number().int().min(1).max(10).default(1),
    provenance: ProvenanceSchema.default(DEFAULT_PROVENANCE),
  })
  .refine((evalCase) => evalCase.id.startsWith(`${evalCase.task}/`), {
    message: "id must start with the task id",
    path: ["id"],
  })
  .refine((evalCase) => evalCase.rev === 1 || evalCase.provenance.reason !== undefined, {
    message: "provenance.reason is required when rev > 1",
    path: ["provenance", "reason"],
  });

export type EvalCase = z.infer<typeof EvalCaseSchema>;
export type EvalCaseInput = z.input<typeof EvalCaseSchema>;
