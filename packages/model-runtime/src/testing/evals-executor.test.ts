import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { RunContext } from "../domain/context.js";
import type { TaskResult } from "../domain/result.js";
import { ZERO_USAGE } from "../domain/usage.js";
import type { ModelRuntime } from "../engine/runtime.js";
import { createRuntimeTaskExecutor, type AnyTaskDefinition } from "./evals-executor.js";

const ctx = { sessionId: "s", turnId: "t" } as RunContext;
const invocation = { usage: ZERO_USAGE } as TaskResult<unknown>["invocation"];

const def = { input: z.object({ n: z.number() }) } as unknown as AnyTaskDefinition;

function runtimeReturning(result: TaskResult<unknown>): { runtime: ModelRuntime; seen: { input: unknown; ctx: RunContext }[] } {
  const seen: { input: unknown; ctx: RunContext }[] = [];
  const runtime: ModelRuntime = {
    run: (_task, input, c) => {
      seen.push({ input, ctx: c });
      return Promise.resolve(result as never);
    },
    stream: () => {
      throw new Error("not used");
    },
  };
  return { runtime, seen };
}

const okResult: TaskResult<unknown> = { ok: true, output: { answer: 42 }, invocation, degraded: false, cached: false };

describe("createRuntimeTaskExecutor", () => {
  it("runs the task with parsed input and returns the output", async () => {
    const { runtime, seen } = runtimeReturning(okResult);
    const ex = createRuntimeTaskExecutor({ runtime, tasks: { t1: def }, context: ctx });
    expect(ex.name).toBe("runtime");
    expect(await ex.execute({ taskId: "t1", input: { n: 1 } })).toEqual({ answer: 42 });
    expect(seen).toEqual([{ input: { n: 1 }, ctx }]);
  });

  it("uses a custom name and a context factory", async () => {
    const { runtime, seen } = runtimeReturning(okResult);
    const ex = createRuntimeTaskExecutor({ runtime, tasks: { t1: def }, name: "x", context: (t) => ({ ...ctx, turnId: t.taskId }) });
    await ex.execute({ taskId: "t1", input: { n: 1 } });
    expect(ex.name).toBe("x");
    expect(seen[0]?.ctx.turnId).toBe("t1");
  });

  it("unknown task -> error value, runtime untouched", async () => {
    const { runtime, seen } = runtimeReturning(okResult);
    const ex = createRuntimeTaskExecutor({ runtime, tasks: {}, context: ctx });
    expect(await ex.execute({ taskId: "nope", input: {} })).toEqual({ error: { kind: "unknown_task", causes: [] } });
    expect(seen).toEqual([]);
  });

  it("invalid input -> invalid_input with issue messages", async () => {
    const { runtime, seen } = runtimeReturning(okResult);
    const ex = createRuntimeTaskExecutor({ runtime, tasks: { t1: def }, context: ctx });
    const out = (await ex.execute({ taskId: "t1", input: { n: "x" } })) as { error: { kind: string; causes: string[] } };
    expect(out.error.kind).toBe("invalid_input");
    expect(out.error.causes).toHaveLength(1);
    expect(seen).toEqual([]);
  });

  it("failed runs become { error } values", async () => {
    const failed: TaskResult<unknown> = {
      ok: false, error: { kind: "invalid_output", causes: [{ kind: "server", retryable: true, message: "m" }] }, invocation, committed: false,
    };
    const ex = createRuntimeTaskExecutor({ runtime: runtimeReturning(failed).runtime, tasks: { t1: def }, context: ctx });
    expect(await ex.execute({ taskId: "t1", input: { n: 1 } })).toEqual({ error: { kind: "invalid_output", causes: [{ kind: "server", retryable: true, message: "m" }] } });
  });
});
