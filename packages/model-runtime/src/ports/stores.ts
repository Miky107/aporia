import type { JsonValue } from "../domain/json.js";
import type { Sha256Hex } from "../domain/ids.js";
import type { InvocationRecord } from "../domain/result.js";
import type { Usage } from "../domain/usage.js";

/** Visible events that a cache hit or a recording replays. */
export type ReplayEvent =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "partial"; readonly pointer: string; readonly value: JsonValue };

export interface StoredInvocation {
  readonly record: InvocationRecord;
  readonly output: unknown;
  readonly events: readonly ReplayEvent[];
}

export interface InvocationStore {
  findByIdempotencyKey(key: Sha256Hex): Promise<StoredInvocation | undefined>;
  findByInputHash(inputHash: Sha256Hex): Promise<StoredInvocation | undefined>;
  save(entry: StoredInvocation): Promise<void>;
}

export interface CachedResponse {
  readonly output: unknown;
  readonly events: readonly ReplayEvent[];
  readonly modelVersion?: string;
}

/** What makes a cached response reusable: the task and prompt revision, the rendered request and the answering model. */
export interface ResponseKey {
  readonly taskId: string;
  readonly promptVersion: number;
  readonly templateHash: Sha256Hex;
  readonly requestHash: Sha256Hex;
  readonly model: string;
  /** False for sampled requests. Persistent stores keep only deterministic keys; memory stores ignore the flag. */
  readonly deterministic: boolean;
}

export interface ResponseCache {
  get(key: ResponseKey): Promise<CachedResponse | undefined>;
  set(key: ResponseKey, response: CachedResponse): Promise<void>;
}

export interface LedgerEntry {
  readonly invocationId: string;
  readonly sessionId: string;
  readonly attemptN: number;
  readonly modelId: string;
  readonly usage: Usage;
  /** Zero when the model has no known price: its tokens are still counted. */
  readonly costMicroUsd: number;
}

export interface CostLedger {
  /** Idempotent on `(invocationId, attemptN)`. */
  record(entry: LedgerEntry): Promise<void>;
  /** Cost already recorded for a learner session, in integer micro-USD. */
  spentMicroUsd(sessionId: string): Promise<number>;
}
