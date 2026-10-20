import type { RunContext } from "../domain/context.js";
import type { RuntimeEvent } from "../domain/events.js";
import type { TaskResult } from "../domain/result.js";
import type { TaskDefinition } from "../registry/tasks.js";
import { resolveDeps } from "./defaults.js";
import { newMemo, streamTask } from "./stream.js";
import type { RuntimeDeps } from "./types.js";

export interface ModelRuntime {
  run<I, O>(task: TaskDefinition<I, O>, input: I, ctx: RunContext): Promise<TaskResult<O>>;
  stream<I, O>(task: TaskDefinition<I, O>, input: I, ctx: RunContext): AsyncIterable<RuntimeEvent<O>>;
}

/** `run` is a reduction of `stream` to its final `done` event. */
export async function reduceToResult<O>(events: AsyncIterable<RuntimeEvent<O>>): Promise<TaskResult<O> | undefined> {
  let result: TaskResult<O> | undefined;
  for await (const ev of events) if (ev.type === "done") result = ev.result;
  return result;
}

export function createModelRuntime(deps: RuntimeDeps): ModelRuntime {
  const resolved = resolveDeps(deps);
  const memo = newMemo();
  const stream: ModelRuntime["stream"] = (task, input, ctx) => streamTask({ deps: resolved, memo }, task, input, ctx);
  return {
    stream,
    run: async (task, input, ctx) => {
      const result = await reduceToResult(stream(task, input, ctx));
      if (!result) throw new Error("model-runtime invariant violated: stream ended without done");
      return result;
    },
  };
}
