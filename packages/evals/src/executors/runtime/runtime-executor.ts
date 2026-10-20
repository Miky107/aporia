import type { ModelRuntime, RunContext } from "@aporia/model-runtime";
import type { ExecOutcome } from "../../domain/exec";
import type { TaskExecutor, TaskInput } from "../../runners/l1/task-executor";
import { rec } from "./access";
import { contextFor } from "./context";
import { failedMeta, metaOf } from "./meta";
import { runtimeFromEnv, type Env } from "./from-env";
import { taskDefinitionFor } from "./tasks";

export interface RuntimeExecutorOptions {
  readonly runtime: ModelRuntime;
  readonly profile: string;
  readonly privacy: "cloud" | "local_only";
  readonly name?: string;
}

const errorOutcome = (profile: string, kind: string, causes: readonly unknown[], started: number): ExecOutcome => ({
  output: { error: { kind, causes } },
  meta: failedMeta(profile, Date.now() - started),
});

function runContext(task: TaskInput, o: RuntimeExecutorOptions, signal: AbortSignal): RunContext {
  return {
    sessionId: `eval:${task.caseId}`,
    turnId: task.caseId,
    assembled: contextFor(task.task, task.input, task.context),
    signal,
    tenancy: { mode: "cloud", privacy: o.privacy, budget: { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } },
    aiMode: "live",
  };
}

/** Runs a task through `@aporia/model-runtime`; failures are `{ error: { kind, causes } }` outputs so schema graders fail deterministically. */
export function createRuntimeExecutor(o: RuntimeExecutorOptions): TaskExecutor {
  return {
    name: o.name ?? "runtime",
    execute: async (task, signal): Promise<ExecOutcome> => {
      const started = Date.now();
      const def = taskDefinitionFor(task.task, task.input, task.context);
      if (def === undefined) {
        return errorOutcome(o.profile, "unknown_task", [task.task], started);
      }
      const result = await o.runtime.run(def, { input: rec(task.input), context: rec(task.context) }, runContext(task, o, signal));
      const meta = metaOf(result.invocation, o.profile);
      return result.ok ? { output: result.output, meta } : { output: { error: { kind: result.error.kind, causes: result.error.causes } }, meta };
    },
  };
}

/** Provider-agnostic runtime executor for `APORIA_PROFILE` (default `local`). */
export function createRuntimeExecutorFromEnv(env: Env): TaskExecutor {
  return createRuntimeExecutor(runtimeFromEnv(env));
}
