import type { TaskDefinition } from "@aporia/model-runtime";
import type { CurriculumDraft, CurriculumTaskInput } from "@aporia/tutor";
import type { CurriculumDrafter, CurriculumSourceInput } from "../../ports/curriculum.js";

/** The part of a task result the drafter reads. The runtime's TaskResult satisfies it structurally. */
export type CurriculumTaskOutcome =
  | { readonly ok: true; readonly output: CurriculumDraft }
  | { readonly ok: false; readonly error: { readonly kind: string } };

/** Runs one typed task with the caller's run context (session, tenancy, budget). Injected by the composition root. */
export type RunCurriculumTask = (
  task: TaskDefinition<CurriculumTaskInput, CurriculumDraft>,
  input: CurriculumTaskInput,
  signal: AbortSignal,
) => Promise<CurriculumTaskOutcome>;

export interface TaskCurriculumDrafterDeps {
  readonly task: TaskDefinition<CurriculumTaskInput, CurriculumDraft>;
  readonly run: RunCurriculumTask;
}

/**
 * Drafter backed by the curriculum.compile task. A failed task throws, so the job retries and then fails with the
 * reason; the handler never stores a draft the model did not produce.
 */
export function createTaskCurriculumDrafter(deps: TaskCurriculumDrafterDeps): CurriculumDrafter {
  return {
    async draft(input, signal) {
      const effective = signal ?? new AbortController().signal;
      const result = await deps.run(deps.task, toTaskInput(input), effective);
      if (result.ok) return result.output;
      throw new Error(`curriculum.compile failed: ${result.error.kind}`, { cause: result.error });
    },
  };
}

/** The compiler sees the section ids and titles only; the store-side fields stay out of the prompt. */
export function toTaskInput(input: CurriculumSourceInput): CurriculumTaskInput {
  return {
    goal: input.goal,
    lang: input.lang,
    outline: input.outline.map((section) => ({ id: section.id, title: section.title })),
    document: input.document,
    existingKeys: [...input.existingKeys],
  };
}
