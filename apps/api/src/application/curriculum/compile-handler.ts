import { CURRICULUM_POLICY, CurriculumDraftSchema, GUARDRAILS } from "@aporia/core/generated";
import {
  compileCurriculum,
  compileInputHash,
  type CompilePolicy,
  type CurriculumIssue,
} from "@aporia/graph";
import { z } from "zod";
import type { JobHandler } from "../../ports/jobs.js";
import type {
  CurriculumCompilePayload,
  CurriculumDrafter,
  CurriculumSource,
  CurriculumStore,
} from "../../ports/curriculum.js";
import { CURRICULUM_MATERIAL_LIMIT } from "./source.js";

/** The compiler limits from contracts/policies.yaml (ADR-036). */
export const CURRICULUM_COMPILE_POLICY: CompilePolicy = {
  maxConcepts: CURRICULUM_POLICY.maxConcepts,
  maxPrerequisites: CURRICULUM_POLICY.maxPrerequisites,
  minEdgeConfidence: CURRICULUM_POLICY.minEdgeConfidence,
};

/** `invalid_draft`: the model output does not match the draft contract. `rejected`: the compiler found hard issues. */
export type CompileFailure = "invalid_draft" | "rejected";

/** Thrown when a compile cannot produce a version. The job retries up to its attempt limit, then fails. Issue codes go to logs, never to the job view. */
export class CurriculumCompileError extends Error {
  readonly failure: CompileFailure;
  readonly issues: readonly CurriculumIssue[];

  constructor(failure: CompileFailure, issues: readonly CurriculumIssue[] = []) {
    const codes = issues.map((issue) => issue.code).join(",");
    super(`curriculum compile ${failure}${codes === "" ? "" : `: ${codes}`}`);
    this.name = "CurriculumCompileError";
    this.failure = failure;
    this.issues = issues;
  }
}

const PayloadSchema = z.strictObject({
  threadId: z.string().min(1).max(64),
  goal: z.string().min(1).max(GUARDRAILS.input.maxChars.goal).optional(),
  materialIds: z.array(z.string().min(1).max(64)).max(CURRICULUM_MATERIAL_LIMIT).optional(),
});

export interface CompileHandlerDeps {
  readonly source: CurriculumSource;
  readonly drafter: CurriculumDrafter;
  readonly store: CurriculumStore;
  readonly policy?: CompilePolicy;
}

/**
 * Runs one curriculum.compile job: load the inputs, draft once, check and compile the draft, then store a version.
 * The model is called once per attempt, so a job makes at most `maxAttempts` calls. The returned id is the stored version.
 */
export function createCompileHandler(
  deps: CompileHandlerDeps,
): JobHandler<CurriculumCompilePayload> {
  const policy = deps.policy ?? CURRICULUM_COMPILE_POLICY;
  return async (job, ctx) => {
    const { threadId, ...options } = PayloadSchema.parse(job.payload);
    const input = await deps.source.load(job.ownerId, threadId, options);
    ctx.signal.throwIfAborted();
    const draft = CurriculumDraftSchema.safeParse(await deps.drafter.draft(input, ctx.signal));
    if (!draft.success) throw new CurriculumCompileError("invalid_draft");
    await ctx.progress(0.5);
    const result = compileCurriculum(draft.data, input.outline, policy);
    if (!result.ok) throw new CurriculumCompileError("rejected", result.issues);
    ctx.signal.throwIfAborted();
    const inputHash = compileInputHash({
      goal: input.goal,
      materials: input.materials,
      outline: input.outline,
      existingKeys: input.existingKeys,
    });
    const { version } = await deps.store.insertVersion(job.ownerId, {
      threadId,
      inputHash,
      jobId: job.id,
      draft: draft.data,
      compiled: result.curriculum,
    });
    return version.id;
  };
}
