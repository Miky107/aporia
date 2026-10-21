import type { RuntimeError } from "../domain/errors.js";
import type { RuntimeEvent } from "../domain/events.js";
import type { ModelRequest } from "../domain/request.js";
import type { AttemptRecord } from "../domain/result.js";
import { computeCostMicroUsd } from "../cost/pricing.js";
import { validateOutput } from "../output/validate.js";
import type { ModelEntry } from "../registry/catalog-schema.js";
import type { RuntimeSpan } from "../ports/tracer.js";
import type { ModelProvider } from "../ports/model-provider.js";
import { attemptAttributes } from "../trace/attributes.js";
import { runAttempt, type AttemptOutcome } from "./attempt.js";
import { addAttempt } from "./progress.js";
import type { BuiltRequest } from "./request-builder.js";
import type { Invocation } from "./invocation.js";
import { totalInputTokens, totalOutputTokens } from "../domain/usage.js";

export type Judged<O> =
  | { readonly kind: "ok"; readonly output: O; readonly outcome: AttemptOutcome }
  | {
      readonly kind: "invalid";
      readonly issues: readonly string[];
      readonly repairable: boolean;
      readonly outcome: AttemptOutcome;
    }
  | { readonly kind: "error"; readonly error: RuntimeError; readonly outcome: AttemptOutcome };

function judge<O>(inv: Invocation<O>, outcome: AttemptOutcome): Judged<O> {
  if (outcome.error) return { kind: "error", error: outcome.error, outcome };
  if (inv.output.kind === "text") return { kind: "ok", output: outcome.text as O, outcome };
  if (outcome.finish === "length") {
    return {
      kind: "invalid",
      issues: ["(root): output truncated (finish: length)"],
      repairable: false,
      outcome,
    };
  }
  const checked = validateOutput(inv.output.schema, outcome.text, inv.deps.policy.maxRepairIssues);
  return checked.ok
    ? { kind: "ok", output: checked.value, outcome }
    : { kind: "invalid", issues: checked.error, repairable: true, outcome };
}

const labelOf = <O>(j: Judged<O>): AttemptRecord["outcome"] =>
  j.kind === "ok" ? "ok" : j.kind === "error" ? j.error.kind : "invalid_output";

/**
 * Silence tolerated before failing over. The policy value suits hosted APIs; a model that declares a slow first token
 * (a coding agent starting its CLI) gets a multiple of that latency instead, so its normal start is not a stall.
 */
const STALL_FIRST_TOKEN_FACTOR = 3;

const stallMsFor = (inv: Invocation<unknown>, entry: ModelEntry): number =>
  Math.max(
    inv.deps.policy.stallFailoverMs,
    entry.features.p50FirstTokenMs * STALL_FIRST_TOKEN_FACTOR,
  );

export interface AttemptTarget {
  readonly entry: ModelEntry;
  readonly provider: ModelProvider;
  readonly built: BuiltRequest;
  readonly request: ModelRequest;
}

/** Runs one provider attempt end to end: events, cost, ledger, span, record. */
export async function* attemptOnce<O>(
  inv: Invocation<O>,
  t: AttemptTarget,
): AsyncGenerator<RuntimeEvent<O>, Judged<O>> {
  const { deps, progress } = inv;
  const n = progress.attempts.length + 1;
  const startedAt = deps.clock.now();
  const span = inv.span.startChild("ai.attempt");
  yield { type: "attempt", n, modelId: t.entry.id, strategy: t.built.strategy };
  const outcome = yield* runAttempt({
    provider: t.provider,
    request: t.request,
    sessionId: inv.ctx.sessionId,
    streamPaths: inv.output.kind === "object" ? inv.output.streamPaths : undefined,
    validatePartial: inv.validatePartial,
    clock: deps.clock,
    ctxSignal: inv.ctx.signal,
    deadline: inv.deadline,
    stallMs: stallMsFor(inv, t.entry),
  });
  const judged = judge(inv, outcome);
  const costMicroUsd = computeCostMicroUsd(
    t.entry.pricing,
    outcome.usage,
    outcome.reportedCostMicroUsd,
  );
  addAttempt(progress, {
    n,
    modelId: t.entry.id,
    strategy: t.built.strategy,
    outcome: labelOf(judged),
    usage: outcome.usage,
    costMicroUsd,
    latencyMs: outcome.latencyMs,
    committed: outcome.committed,
  });
  if (outcome.firstTokenMs !== undefined)
    progress.firstTokenMs ??= startedAt - progress.startedAt + outcome.firstTokenMs;
  progress.last = {
    modelId: t.entry.id,
    adapter: `${t.provider.adapter.kind}:${t.provider.adapter.version}`,
    strategy: t.built.strategy,
    requestHash: t.built.requestHash,
    ...(outcome.modelVersion === undefined ? {} : { modelVersion: outcome.modelVersion }),
  };
  await deps.ledger.record({
    invocationId: inv.keys.invocationId,
    sessionId: inv.ctx.sessionId,
    attemptN: n,
    modelId: t.entry.id,
    usage: outcome.usage,
    costMicroUsd,
  });
  endAttemptSpan(span, t, judged, costMicroUsd);
  yield { type: "usage", usage: outcome.usage, costMicroUsd };
  return judged;
}

function endAttemptSpan<O>(
  span: RuntimeSpan,
  t: AttemptTarget,
  j: Judged<O>,
  costMicroUsd: number,
): void {
  const u = j.outcome.usage;
  span.setAttributes(
    attemptAttributes({
      provider: t.entry.provider,
      requestModel: t.entry.providerModelId,
      inputTokens: totalInputTokens(u),
      outputTokens: totalOutputTokens(u),
      cacheReadTokens: u.input.cacheRead,
      cacheWriteTokens: u.input.cacheWrite,
      finish: j.outcome.finish ?? "error",
      strategy: t.built.strategy,
      costMicroUsd,
      committed: j.outcome.committed,
      ...(j.outcome.modelVersion === undefined ? {} : { responseModel: j.outcome.modelVersion }),
      ...(j.kind === "error" ? { errorKind: j.error.kind } : {}),
    }),
  );
  span.end(j.kind === "ok" ? "ok" : "error");
}
