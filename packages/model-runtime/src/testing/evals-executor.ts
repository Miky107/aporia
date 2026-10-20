import type { RunContext } from "../domain/context.js";
import type { ModelRuntime } from "../engine/runtime.js";
import type { TaskDefinition } from "../registry/tasks.js";

/** Structural twin of the evals package's task input; no import of `@aporia/evals`. */
export interface EvalTaskInput { readonly taskId: string; readonly input: unknown }

export interface RuntimeTaskExecutor {
  readonly name: string;
  execute(task: EvalTaskInput): Promise<unknown>;
}

// `any` is the only way to hold heterogeneous task definitions in one table (their input type is contravariant).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyTaskDefinition = TaskDefinition<any, unknown>;

export interface ExecutorOptions {
  readonly runtime: ModelRuntime;
  readonly tasks: Readonly<Record<string, AnyTaskDefinition>>;
  readonly context: RunContext | ((task: EvalTaskInput) => RunContext);
  readonly name?: string;
}

/** Runs a task through the runtime; failures become `{ error }` values so schema graders fail deterministically. */
export function createRuntimeTaskExecutor(o: ExecutorOptions): RuntimeTaskExecutor {
  return {
    name: o.name ?? "runtime",
    execute: async (task) => {
      const def = o.tasks[task.taskId];
      if (!def) return { error: { kind: "unknown_task", causes: [] } };
      const parsed = def.input.safeParse(task.input);
      if (!parsed.success) return { error: { kind: "invalid_input", causes: parsed.error.issues.map((i) => i.message) } };
      const ctx = typeof o.context === "function" ? o.context(task) : o.context;
      const result = await o.runtime.run(def, parsed.data as unknown, ctx);
      return result.ok ? result.output : { error: { kind: result.error.kind, causes: result.error.causes } };
    },
  };
}
