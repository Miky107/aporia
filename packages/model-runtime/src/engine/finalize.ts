import type { RunContext } from "../domain/context.js";
import type { PromptContract } from "../domain/contract.js";
import type { RuntimeError, TaskError, TaskErrorKind } from "../domain/errors.js";
import type { InvocationRecord, TaskResult } from "../domain/result.js";
import { hashOf } from "../registry/hash.js";
import type { Progress } from "./progress.js";
import type { InvocationKeys } from "./types.js";

const NONE_HASH = "0".repeat(64);

export interface RecordInput {
  readonly keys: InvocationKeys;
  readonly contract: PromptContract;
  readonly ctx: RunContext;
  readonly progress: Progress;
  readonly now: number;
  readonly cached: boolean;
  readonly output?: unknown;
}

function optionalFields(i: RecordInput): Partial<Pick<InvocationRecord, "outputHash" | "modelVersion" | "firstTokenMs">> {
  const { progress: p } = i;
  return {
    ...(i.output === undefined ? {} : { outputHash: hashOf(i.output) }),
    ...(p.last?.modelVersion === undefined ? {} : { modelVersion: p.last.modelVersion }),
    ...(p.firstTokenMs === undefined ? {} : { firstTokenMs: p.firstTokenMs }),
  };
}

export function buildRecord(i: RecordInput): InvocationRecord {
  const { progress: p, keys, contract, ctx } = i;
  const last = p.last;
  return {
    ...optionalFields(i),
    invocationId: keys.invocationId,
    idempotencyKey: keys.idempotencyKey,
    sessionId: ctx.sessionId,
    turnId: ctx.turnId,
    taskId: keys.taskId,
    promptVersion: contract.promptVersion,
    templateHash: contract.templateHash,
    inputHash: keys.inputHash,
    requestHash: last?.requestHash ?? NONE_HASH,
    modelId: last?.modelId ?? "none",
    adapter: last?.adapter ?? "none",
    strategy: last?.strategy ?? "text",
    attempts: p.attempts,
    usage: p.usage,
    costMicroUsd: p.costMicroUsd,
    latencyMs: i.now - p.startedAt,
    degraded: p.degraded,
    cached: i.cached,
    trimmedBlocks: [...p.trimmed],
    tenancyMode: ctx.tenancy.mode,
  };
}

export const successResult = <O>(i: RecordInput, output: O): TaskResult<O> => ({
  ok: true,
  output,
  invocation: buildRecord({ ...i, output }),
  degraded: i.progress.degraded,
  cached: i.cached,
});

export const failureResult = (i: RecordInput, kind: TaskErrorKind, committed: boolean): TaskResult<never> => {
  const error: TaskError = { kind, causes: [...i.progress.causes] };
  return { ok: false, error, invocation: buildRecord(i), committed };
};

export const causeOf = (p: Progress, error: RuntimeError): void => {
  p.causes.push(error);
};
