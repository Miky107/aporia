import { z } from "zod";
import { GRADER_IDS } from "../graders/ids";

const CASE_ID_PATTERN = /^[a-z][a-z0-9.-]*\/[a-z0-9][a-z0-9-]*$/;

/** One eval case, as written in contracts/evals/**\/*.yaml (ADR-021 section 2). */
export const EvalCaseSchema = z
  .strictObject({
    id: z.string().regex(CASE_ID_PATTERN, "id must look like '<task>/<slug>'"),
    task: z.string().min(1),
    tags: z.array(z.string()).default([]),
    input: z.record(z.string(), z.unknown()),
    context: z.record(z.string(), z.unknown()).default({}),
    expect: z.record(z.string(), z.unknown()),
    graders: z.array(z.enum(GRADER_IDS)).min(1),
  })
  .refine((evalCase) => evalCase.id.startsWith(`${evalCase.task}/`), {
    message: "id must start with the task id",
    path: ["id"],
  });

export type EvalCase = z.infer<typeof EvalCaseSchema>;
export type EvalCaseInput = z.input<typeof EvalCaseSchema>;
