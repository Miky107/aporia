import { runtimeError, type RuntimeError } from "../domain/errors.js";
import type { ProviderEvent, RuntimeEvent } from "../domain/events.js";
import type { JsonPointerPattern } from "../domain/json.js";
import type { ModelRequest } from "../domain/request.js";
import type { Usage } from "../domain/usage.js";
import type { Clock } from "../ports/clock.js";
import type { ModelProvider } from "../ports/model-provider.js";
import type { ReplayEvent } from "../ports/stores.js";
import type { ClosedValue } from "../output/incremental-json.js";
import { applyEvent, newAttemptState, type AttemptState } from "./attempt-state.js";
import { pullWithin, type Deadline } from "./deadline.js";

export interface AttemptArgs {
  readonly provider: ModelProvider;
  readonly request: ModelRequest;
  /** Conversation the attempt belongs to; forwarded to providers that keep per-thread state. */
  readonly sessionId: string;
  /** Present for structured output; `undefined` means plain text. */
  readonly streamPaths: readonly JsonPointerPattern[] | undefined;
  readonly validatePartial: (c: ClosedValue) => boolean;
  readonly clock: Clock;
  readonly ctxSignal: AbortSignal;
  readonly deadline: Deadline;
  readonly stallMs: number;
}

export interface AttemptOutcome {
  readonly error: RuntimeError | undefined;
  readonly finish: AttemptState["finish"];
  readonly text: string;
  readonly usage: Usage;
  readonly reportedCostMicroUsd: number | undefined;
  readonly committed: boolean;
  readonly firstTokenMs: number | undefined;
  readonly latencyMs: number;
  readonly modelVersion: string | undefined;
  readonly replay: readonly ReplayEvent[];
}

const release = (it: AsyncIterator<ProviderEvent>): void => {
  void Promise.resolve(it.return?.()).catch(() => undefined);
};

const abortedError = (): RuntimeError => runtimeError("aborted", "aborted by caller");

/** Terminal error implied by a finish reason or by the stream ending early; `undefined` when the attempt completed. */
function endError(s: AttemptState): RuntimeError | undefined {
  if (s.error) return s.error;
  if (s.finish === undefined) return runtimeError("network", "stream ended without a finish event");
  if (s.finish === "aborted") return abortedError();
  if (s.finish === "refusal" || s.finish === "content-filter")
    return runtimeError("refusal", `model finished with ${s.finish}`);
  return undefined;
}

/**
 * One provider call, reduced pull by pull. Stall and deadline are enforced per pull; the generator yields only
 * visible runtime events and returns the outcome (never throws for provider failures).
 */
export async function* runAttempt(
  a: AttemptArgs,
): AsyncGenerator<RuntimeEvent<never>, AttemptOutcome> {
  const stop = new AbortController();
  const signal = AbortSignal.any([a.ctxSignal, stop.signal]);
  const startedAt = a.clock.now();
  const s = newAttemptState(a.streamPaths);
  const cfg = { now: () => a.clock.now(), startedAt, validatePartial: a.validatePartial };
  const stream = a.provider.stream(a.request, signal, { sessionId: a.sessionId });
  const it = stream[Symbol.asyncIterator]();
  while (s.finish === undefined && s.error === undefined) {
    const pulled = await pullWithin(
      it,
      Math.min(a.stallMs, a.deadline.remaining()),
      a.clock,
      signal,
    );
    if (pulled.kind === "timeout") {
      s.error =
        a.deadline.remaining() <= 0
          ? runtimeError("timeout", "deadline reached")
          : runtimeError("stall", `no data for ${String(a.stallMs)} ms`);
    } else if (pulled.kind === "aborted") {
      s.error = abortedError();
    } else if (pulled.result.done) {
      break;
    } else {
      yield* applyEvent(s, pulled.result.value, cfg);
    }
  }
  stop.abort();
  release(it);
  return {
    error: endError(s),
    finish: s.finish,
    text: s.chunks.join(""),
    usage: s.usage,
    reportedCostMicroUsd: s.reportedCostMicroUsd,
    committed: s.committed,
    firstTokenMs: s.firstTokenMs,
    latencyMs: a.clock.now() - startedAt,
    modelVersion: s.modelVersion,
    replay: s.replay,
  };
}
