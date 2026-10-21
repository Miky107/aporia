import type { RunContext } from "../domain/context.js";
import type { RuntimeEvent } from "../domain/events.js";
import { runtimeError, type RuntimeError } from "../domain/errors.js";
import type { TaskResult } from "../domain/result.js";
import type { Sha256Hex } from "../domain/ids.js";
import type { TaskDefinition } from "../registry/tasks.js";
import { compileTemplate, type PromptTemplate } from "../template/template.js";
import { createPartialValidator } from "./partials.js";
import type { RuntimeSpan } from "../ports/tracer.js";
import { taskAttributes } from "../trace/attributes.js";
import { createDeadline, scaleTimeout, timeoutScaleOf } from "./deadline.js";
import { failureResult, type RecordInput } from "./finalize.js";
import { computeIdempotencyKey, computeInputHash } from "./idempotency.js";
import type { Invocation } from "./invocation.js";
import { newProgress, type Progress } from "./progress.js";
import { reuseOutput } from "./replay.js";
import type { RequestSource } from "./request-builder.js";
import type { ResolvedDeps } from "./types.js";
import { walkLadder } from "./walk.js";
import type { StoredInvocation } from "../ports/stores.js";

/** Per-runtime memo tables: compiled templates and per-(task, model) strategy choices. */
export interface EngineMemo {
  readonly templates: Map<string, PromptTemplate>;
  readonly strategies: RequestSource["strategies"];
}

export const newMemo = (): EngineMemo => ({ templates: new Map(), strategies: new Map() });

interface Run<I, O> {
  readonly deps: ResolvedDeps;
  readonly memo: EngineMemo;
  readonly task: TaskDefinition<I, O>;
  readonly rawInput: unknown;
  readonly ctx: RunContext;
  readonly progress: Progress;
  readonly base: RecordInput;
  readonly span: RuntimeSpan;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function failWith<I, O>(run: Run<I, O>, kind: "no_route", cause: RuntimeError): RuntimeEvent<O> {
  run.progress.causes.push(cause);
  return { type: "done", result: failureResult(run.base, kind, false) };
}

function templateFor(
  memo: EngineMemo,
  task: TaskDefinition<unknown, unknown>,
): PromptTemplate | string {
  const { taskId, templateHash } = task.contract;
  const key = `${taskId}@${templateHash}`;
  const cached = memo.templates.get(key);
  if (cached) return cached;
  const compiled = compileTemplate(task.contract);
  if (!compiled.ok) return compiled.error.message;
  memo.templates.set(key, compiled.value);
  return compiled.value;
}

async function findStored(
  deps: ResolvedDeps,
  keys: RecordInput["keys"],
  ctx: RunContext,
): Promise<StoredInvocation | undefined> {
  const byKey = await deps.invocations.findByIdempotencyKey(keys.idempotencyKey);
  if (byKey) return byKey;
  return ctx.aiMode === "recorded" ? deps.invocations.findByInputHash(keys.inputHash) : undefined;
}

async function* replayStored<I, O>(run: Run<I, O>): AsyncGenerator<RuntimeEvent<O>, boolean> {
  const stored = await findStored(run.deps, run.base.keys, run.ctx);
  const reused = stored ? reuseOutput(run.task.output, stored.output) : undefined;
  if (!stored || !reused) return false;
  yield* stored.events;
  const result: TaskResult<O> = {
    ok: true,
    output: reused.value,
    invocation: stored.record,
    degraded: stored.record.degraded,
    cached: stored.record.cached,
  };
  yield { type: "done", result };
  return true;
}

async function* body<I, O>(run: Run<I, O>): AsyncGenerator<RuntimeEvent<O>> {
  const { deps, task, ctx } = run;
  const parsed = task.input.safeParse(run.rawInput);
  if (!parsed.success) {
    yield failWith(
      run,
      "no_route",
      runtimeError("invalid_request", `input rejected by the task schema: ${parsed.error.message}`),
    );
    return;
  }
  const template = templateFor(run.memo, task as TaskDefinition<unknown, unknown>);
  if (typeof template === "string") {
    yield failWith(
      run,
      "no_route",
      runtimeError("invalid_request", `template rejected: ${template}`),
    );
    return;
  }
  if (yield* replayStored(run)) return;
  if (ctx.aiMode === "recorded") {
    yield failWith(run, "no_route", runtimeError("invalid_request", "no recording for this input"));
    return;
  }
  const input = parsed.data;
  const source: RequestSource = {
    deps,
    contract: task.contract,
    output: task.output,
    template,
    vars: (context) => task.vars(input, context),
    ctx,
    strategies: run.memo.strategies,
  };
  // Read before any attempt of this invocation is recorded, so the attempts' own cost is not counted twice.
  const budget = {
    ...ctx.tenancy.budget,
    spentMicroUsd: await deps.ledger.spentMicroUsd(ctx.sessionId),
  };
  const inv: Invocation<O> = {
    deps,
    contract: task.contract,
    output: task.output,
    source,
    ctx,
    budget,
    keys: run.base.keys,
    deadline: createDeadline(
      deps.clock,
      scaleTimeout(task.contract.timeoutMs, timeoutScaleOf(deps.registry.catalog)),
    ),
    span: run.span,
    progress: run.progress,
    validatePartial: createPartialValidator(
      task.output.kind === "object" ? task.output.streamSchemas : undefined,
    ),
  };
  yield* walkLadder(inv);
}

interface Env {
  readonly deps: ResolvedDeps;
  readonly memo: EngineMemo;
}

function makeRun<I, O>(
  env: Env,
  task: TaskDefinition<I, O>,
  rawInput: unknown,
  ctx: RunContext,
): Run<I, O> {
  const { deps, memo } = env;
  const parsed = task.input.safeParse(rawInput);
  const inputHash: Sha256Hex = computeInputHash(
    task.contract,
    parsed.success ? parsed.data : rawInput,
    ctx.assembled,
  );
  const keys = {
    taskId: task.contract.taskId,
    invocationId: deps.newId(),
    inputHash,
    idempotencyKey: computeIdempotencyKey(
      ctx.sessionId,
      ctx.turnId,
      task.contract.taskId,
      inputHash,
    ),
  };
  const progress = newProgress(deps.clock.now(), deps.policy.repairMaxAttempts);
  const span = deps.tracer.startSpan(
    `ai.task.${task.contract.taskId}`,
    { "aporia.prompt_version": task.contract.promptVersion },
    ctx.traceparent,
  );
  const base: RecordInput = {
    keys,
    contract: task.contract,
    ctx,
    progress,
    now: deps.clock.now(),
    cached: false,
  };
  return { deps, memo, task, rawInput, ctx, progress, base, span };
}

/** Telemetry must never lose or alter a result: a failing tracer is swallowed here. */
function endSpan<I, O>(run: Run<I, O>, result: TaskResult<O>): void {
  try {
    run.span.setAttributes(taskAttributes(result.invocation));
    run.span.end(result.ok ? "ok" : "error");
  } catch {
    // intentionally ignored
  }
}

/**
 * Pull-based event stream of one task invocation. `done` is emitted exactly once and last; the single
 * catch below only turns an unexpected exception (a bug) into that final `done`, never into control flow.
 */
export async function* streamTask<I, O>(
  env: Env,
  task: TaskDefinition<I, O>,
  rawInput: unknown,
  ctx: RunContext,
): AsyncGenerator<RuntimeEvent<O>> {
  const { deps } = env;
  const run = makeRun(env, task, rawInput, ctx);
  let finished = false;
  try {
    for await (const ev of body(run)) {
      if (ev.type === "done") {
        finished = true;
        endSpan(run, ev.result);
      }
      yield ev;
    }
  } catch (e) {
    if (finished) return;
    run.progress.causes.push(runtimeError("server", `internal error: ${message(e)}`));
    const result = failureResult(
      { ...run.base, now: deps.clock.now() },
      "provider_unavailable",
      false,
    );
    endSpan(run, result);
    yield { type: "done", result };
  }
}
