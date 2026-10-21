import { TURN_LIMITS } from "@aporia/core/generated";
import type {
  AssembledContext,
  ModelRuntime,
  TaskDefinition,
  TaskResult,
} from "@aporia/model-runtime";
import { describe, expect, it, vi } from "vitest";
import type { TurnInput, TutorSink } from "../domain/types.js";
import type { ResolvedDeps } from "./deps.js";
import { TurnRun } from "./turn-run.js";

const task = {} as TaskDefinition<unknown, unknown>;
const assembled = {} as AssembledContext;

/** Only `invocation.costMicroUsd`, `invocation.cached` and the outer `ok`/`cached`/`output` are read by TurnRun. */
const result = (costMicroUsd: number, cached = false): TaskResult<unknown> =>
  ({
    ok: true,
    output: {},
    degraded: false,
    cached,
    invocation: { costMicroUsd, cached },
  }) as unknown as TaskResult<unknown>;

/** A run whose model calls each return the given result; only the fields TurnRun reads are present. */
function turnWith(
  results: readonly TaskResult<unknown>[],
  limits: { maxModelCalls?: number; maxTurnMicroUsd?: number },
) {
  const queue = [...results];
  const run = vi.fn(() => Promise.resolve(queue.shift()));
  const runtime = { run, stream: vi.fn() } as unknown as ModelRuntime;
  const deps = {
    runtime,
    limits: { ...TURN_LIMITS, maxTurnMicroUsd: Number.POSITIVE_INFINITY, ...limits },
    tenancy: { mode: "local" },
    aiMode: "local",
  } as unknown as ResolvedDeps;
  const turn = new TurnRun(
    deps,
    { sessionId: "s1", turnId: "t1" } as unknown as TurnInput,
    {} as TutorSink,
  );
  return { turn, run };
}

describe("TurnRun call admission", () => {
  it("refuses the next call once actual spend reaches the turn USD cap", async () => {
    const { turn, run } = turnWith([result(60), result(60), result(60)], {
      maxTurnMicroUsd: 100,
      maxModelCalls: 6,
    });
    expect((await turn.call(task, {}, assembled)).ok).toBe(true);
    expect((await turn.call(task, {}, assembled)).ok).toBe(true);
    expect(await turn.call(task, {}, assembled)).toEqual({ ok: false, kind: "limit" });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("does not count cached results toward the turn USD cap", async () => {
    const { turn, run } = turnWith([result(500, true), result(500, true), result(10)], {
      maxTurnMicroUsd: 100,
      maxModelCalls: 6,
    });
    await turn.call(task, {}, assembled);
    await turn.call(task, {}, assembled);
    expect((await turn.call(task, {}, assembled)).ok).toBe(true);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("stops at the call cap even when no USD cap is set", async () => {
    const { turn, run } = turnWith([result(0), result(0), result(0)], { maxModelCalls: 2 });
    await turn.call(task, {}, assembled);
    await turn.call(task, {}, assembled);
    expect(await turn.call(task, {}, assembled)).toEqual({ ok: false, kind: "limit" });
    expect(run).toHaveBeenCalledTimes(2);
  });
});
