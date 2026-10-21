import type { RunContext, ModelRuntime, TaskDefinition } from "@aporia/model-runtime";
import {
  notebookSummaryTask,
  retentionInterpretTask,
  retentionQuestionTask,
  retentionReplyTask,
} from "@aporia/tutor";
import type { NotebookModel } from "../../ports/notebook-model.js";
import type { IdGenerator } from "../../ports/runtime.js";

/** A notebook call is a background or short request; a model that stalls longer than this is abandoned. */
export const NOTEBOOK_CALL_TIMEOUT_MS = 60_000;

export interface RuntimeNotebookModelDeps {
  readonly runtime: ModelRuntime;
  readonly tenancy: RunContext["tenancy"];
  readonly ids: IdGenerator;
}

/**
 * One guarded run per call. Notebook calls are not turns, so each gets its own session and turn id and an empty
 * assembled context: every input reaches the prompt through the task's own variables.
 */
export async function invoke<I, O>(
  deps: RuntimeNotebookModelDeps,
  task: TaskDefinition<I, O>,
  input: I,
): Promise<O> {
  const ctx: RunContext = {
    sessionId: deps.ids.next(),
    turnId: deps.ids.next(),
    assembled: { blocks: [] },
    signal: AbortSignal.timeout(NOTEBOOK_CALL_TIMEOUT_MS),
    tenancy: deps.tenancy,
    aiMode: "live",
  };
  const result = await deps.runtime.run(task, input, ctx);
  if (!result.ok) {
    throw new Error(`${task.contract.taskId} produced no output: ${result.error.kind}`);
  }
  return result.output;
}

/** The notebook model backed by the guarded model runtime. Outputs are parsed by the runtime against the contract schemas. */
export function createRuntimeNotebookModel(deps: RuntimeNotebookModelDeps): NotebookModel {
  return {
    summarize: (input) => invoke(deps, notebookSummaryTask, input),
    retentionQuestion: (input) => invoke(deps, retentionQuestionTask, input),
    interpretAnswer: (input) => invoke(deps, retentionInterpretTask, input),
    replyTo: (input) => invoke(deps, retentionReplyTask, input),
  };
}
