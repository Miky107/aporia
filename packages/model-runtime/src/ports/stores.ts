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

export interface ResponseCache {
  get(requestHash: Sha256Hex): Promise<CachedResponse | undefined>;
  set(requestHash: Sha256Hex, response: CachedResponse): Promise<void>;
}

export interface LedgerEntry {
  readonly invocationId: string;
  readonly attemptN: number;
  readonly modelId: string;
  readonly usage: Usage;
  readonly costMicroUsd: number;
}

export interface CostLedger {
  /** Idempotent on `(invocationId, attemptN)`. */
  record(entry: LedgerEntry): Promise<void>;
}
