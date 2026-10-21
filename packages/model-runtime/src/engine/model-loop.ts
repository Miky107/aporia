import type { ErrorKind, RuntimeError } from "../domain/errors.js";
import { runtimeError } from "../domain/errors.js";
import type { RuntimeEvent } from "../domain/events.js";
import type { TaskResult } from "../domain/result.js";
import { estimateCostMicroUsd, withinBudget } from "../budget/guard.js";
import { withRepair } from "../output/repair.js";
import type { ModelEntry } from "../registry/catalog-schema.js";
import type { LadderPick } from "../routing/ladder.js";
import { attemptOnce, type Judged } from "./attempt-runner.js";
import { failureResult, successResult } from "./finalize.js";
import { recordInput, type Invocation } from "./invocation.js";
import { reuseOutput } from "./replay.js";
import { decideRetry } from "./retry.js";
import { buildRequest, type BuiltRequest } from "./request-builder.js";
import type { ModelProvider } from "../ports/model-provider.js";
import type { ModelRequest } from "../domain/request.js";
import type { PromptContract } from "../domain/contract.js";
import type { ResponseKey } from "../ports/stores.js";

/** `done`: terminal result for the invocation. `next`: try the next ladder candidate (reason feeds the `fallback` event). */
export type ModelStep<O> =
  | { readonly kind: "done"; readonly result: TaskResult<O> }
  | { readonly kind: "next"; readonly reason?: ErrorKind };

type Verdict =
  | { readonly kind: "repair"; readonly request: ModelRequest }
  | { readonly kind: "retry"; readonly delayMs: number; readonly reason: ErrorKind }
  | { readonly kind: "stop"; readonly step: ModelStep<never> };

const done = <O>(result: TaskResult<O>): ModelStep<O> => ({ kind: "done", result });

function stopFailure<O>(
  inv: Invocation<O>,
  kind: Parameters<typeof failureResult>[1],
  committed: boolean,
): Verdict {
  return { kind: "stop", step: done(failureResult(recordInput(inv, false), kind, committed)) };
}

function invalidVerdict<O>(
  inv: Invocation<O>,
  built: BuiltRequest,
  j: Extract<Judged<O>, { kind: "invalid" }>,
): Verdict {
  const { progress } = inv;
  if (j.outcome.committed || !j.repairable || progress.repairsLeft <= 0)
    return stopFailure(inv, "invalid_output", j.outcome.committed);
  progress.repairsLeft -= 1;
  return { kind: "repair", request: withRepair(built.request, j.issues) };
}

interface Failure {
  readonly entry: ModelEntry;
  readonly error: RuntimeError;
  readonly committed: boolean;
  readonly retries: number;
}

function errorVerdict<O>(inv: Invocation<O>, f: Failure): Verdict {
  const { entry, error, committed, retries } = f;
  inv.progress.causes.push(error);
  if (error.kind === "aborted" || inv.ctx.signal.aborted)
    return stopFailure(inv, "aborted", committed);
  if (error.kind === "timeout" && inv.deadline.remaining() <= 0)
    return stopFailure(inv, "deadline", committed);
  if (committed) return stopFailure(inv, "provider_unavailable", true);
  const decision = decideRetry({
    error,
    retriesUsed: retries,
    remainingMs: inv.deadline.remaining(),
    p50FirstTokenMs: entry.features.p50FirstTokenMs,
    defaultBackoffMs: inv.deps.policy.retryBackoffMs,
  });
  return decision.retry
    ? { kind: "retry", delayMs: decision.delayMs, reason: error.kind }
    : { kind: "stop", step: { kind: "next", reason: error.kind } };
}

/** The cache identity of a rendered request on one model. Sampled requests (temperature above 0) are not deterministic. */
const responseKeyOf = (
  contract: PromptContract,
  requestHash: string,
  model: string,
): ResponseKey => ({
  taskId: contract.taskId,
  promptVersion: contract.promptVersion,
  templateHash: contract.templateHash,
  requestHash,
  model,
  deterministic: contract.temperature === 0,
});

async function finishOk<O>(
  inv: Invocation<O>,
  built: BuiltRequest,
  j: Extract<Judged<O>, { kind: "ok" }>,
): Promise<TaskResult<O>> {
  const result = successResult(recordInput(inv, false, j.output), j.output);
  await inv.deps.invocations.save({
    record: result.invocation,
    output: j.output,
    events: j.outcome.replay,
  });
  if (inv.contract.cache === "by-hash") {
    await inv.deps.cache.set(
      responseKeyOf(inv.contract, built.requestHash, result.invocation.modelId),
      {
        output: j.output,
        events: j.outcome.replay,
        ...(j.outcome.modelVersion === undefined ? {} : { modelVersion: j.outcome.modelVersion }),
      },
    );
  }
  return result;
}

interface Target {
  readonly entry: ModelEntry;
  readonly provider: ModelProvider;
  readonly built: BuiltRequest;
}

/** Attempts on one model: transport retry (once), repair (once per invocation), and terminal verdicts. */
async function* attemptLoop<O>(
  inv: Invocation<O>,
  t: Target,
): AsyncGenerator<RuntimeEvent<O>, ModelStep<O>> {
  let request = t.built.request;
  let retries = 0;
  for (;;) {
    const j = yield* attemptOnce(inv, { ...t, request });
    if (j.kind === "ok") return done(await finishOk(inv, t.built, j));
    const verdict =
      j.kind === "invalid"
        ? invalidVerdict(inv, t.built, j)
        : errorVerdict(inv, {
            entry: t.entry,
            error: j.error,
            committed: j.outcome.committed,
            retries,
          });
    if (verdict.kind === "stop") return verdict.step;
    if (verdict.kind === "repair") {
      yield { type: "repair", reason: "invalid_output" };
      request = verdict.request;
      continue;
    }
    yield { type: "retry", reason: verdict.reason };
    if ((await inv.deps.clock.sleep(verdict.delayMs, inv.ctx.signal)) === "aborted")
      return stopAfterAbort(inv);
    retries += 1;
  }
}

function stopAfterAbort<O>(inv: Invocation<O>): ModelStep<O> {
  inv.progress.causes.push(runtimeError("aborted", "aborted during backoff"));
  return done(failureResult(recordInput(inv, false), "aborted", false));
}

/** Cache hit: replays the recorded visible events and returns the stored output as a cached result. */
async function* fromCache<O>(
  inv: Invocation<O>,
  t: Target,
): AsyncGenerator<RuntimeEvent<O>, ModelStep<O> | undefined> {
  const hit = await inv.deps.cache.get(
    responseKeyOf(inv.contract, t.built.requestHash, t.entry.id),
  );
  const reused = hit ? reuseOutput(inv.output, hit.output) : undefined;
  if (!hit || !reused) return undefined;
  yield* hit.events;
  inv.progress.last = {
    modelId: t.entry.id,
    adapter: `${t.provider.adapter.kind}:${t.provider.adapter.version}`,
    strategy: t.built.strategy,
    requestHash: t.built.requestHash,
    ...(hit.modelVersion === undefined ? {} : { modelVersion: hit.modelVersion }),
  };
  return done(successResult(recordInput(inv, true, reused.value), reused.value));
}

/** Resolves a candidate to a runnable target, or explains why it is skipped. */
function resolveTarget<O>(inv: Invocation<O>, entry: ModelEntry): Target | ModelStep<O> {
  const { progress, deps } = inv;
  progress.candidatesSeen += 1;
  const provider = deps.providers.get(entry.provider);
  if (!provider) {
    progress.causes.push(
      runtimeError("invalid_request", `no provider wired for ${entry.provider}`),
    );
    return { kind: "next", reason: "invalid_request" };
  }
  const built = buildRequest(inv.source, entry);
  if (!built.ok) {
    progress.causes.push(built.error);
    return { kind: "next", reason: "invalid_request" };
  }
  for (const id of built.value.trimmed) progress.trimmed.add(id);
  const estimate = estimateCostMicroUsd(
    entry.pricing,
    built.value.estimatedInputTokens,
    built.value.request.maxOutputTokens,
  );
  const affordable = withinBudget({
    view: inv.budget,
    invocationSpentMicroUsd: progress.costMicroUsd,
    estimateMicroUsd: estimate,
    hardStopAt: deps.policy.hardStopAt,
    enforce: inv.ctx.tenancy.mode === "cloud",
  });
  if (!affordable) {
    progress.budgetBlocked = true;
    return { kind: "next", reason: "quota" };
  }
  return { entry, provider, built: built.value };
}

const isStep = <O>(x: Target | ModelStep<O>): x is ModelStep<O> => "kind" in x;

export async function* tryModel<O>(
  inv: Invocation<O>,
  pick: LadderPick,
): AsyncGenerator<RuntimeEvent<O>, ModelStep<O>> {
  const target = resolveTarget(inv, pick.model);
  if (isStep(target)) return target;
  inv.progress.degraded = pick.degraded;
  if (inv.contract.cache === "by-hash" || inv.ctx.aiMode === "cache-only") {
    const cached = yield* fromCache(inv, target);
    if (cached) return cached;
  }
  if (inv.ctx.aiMode !== "live") return { kind: "next" };
  return yield* attemptLoop(inv, target);
}
