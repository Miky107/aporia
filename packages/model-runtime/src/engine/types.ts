import type { ProviderId, Sha256Hex, TaskId } from "../domain/ids.js";
import type { StructuredStrategy } from "../domain/request.js";
import type { ModelProvider } from "../ports/model-provider.js";
import type { Clock } from "../ports/clock.js";
import type { CostLedger, InvocationStore, ResponseCache } from "../ports/stores.js";
import type { RuntimeTracer } from "../ports/tracer.js";
import type { ModelRegistry } from "../registry/models.js";
import type { FallbackLadder } from "../routing/ladder.js";

/** Runtime knobs; the real values come from `policies.yaml` (ADR-028). */
export interface RuntimePolicy {
  readonly strategyOrder: readonly StructuredStrategy[];
  readonly allowPrompted: boolean;
  readonly repairMaxAttempts: number;
  readonly maxRepairIssues: number;
  readonly stallFailoverMs: number;
  readonly retryBackoffMs: number;
  readonly hardStopAt: number;
  readonly charsPerToken: number;
  readonly ladder: FallbackLadder;
}

export interface RuntimeDeps {
  readonly registry: ModelRegistry;
  readonly providers: ReadonlyMap<ProviderId, ModelProvider>;
  readonly policy?: Partial<RuntimePolicy>;
  readonly invocations?: InvocationStore;
  readonly cache?: ResponseCache;
  readonly ledger?: CostLedger;
  readonly tracer?: RuntimeTracer;
  readonly clock?: Clock;
  /** Injected by the tutor from `guardrails`; the runtime never decides how untrusted text is fenced. */
  readonly encodeUntrusted?: (text: string) => string;
  readonly newId?: () => string;
}

export type ResolvedDeps = Required<Omit<RuntimeDeps, "policy">> & { readonly policy: RuntimePolicy };

export interface InvocationKeys {
  readonly taskId: TaskId;
  readonly invocationId: string;
  readonly inputHash: Sha256Hex;
  readonly idempotencyKey: Sha256Hex;
}
