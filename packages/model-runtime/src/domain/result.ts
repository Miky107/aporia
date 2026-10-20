import type { ErrorKind, TaskError } from "./errors.js";
import type { ModelId, Sha256Hex, TaskId } from "./ids.js";
import type { StructuredStrategy } from "./request.js";
import type { Usage } from "./usage.js";

export interface AttemptRecord {
  readonly n: number;
  readonly modelId: ModelId;
  readonly strategy: StructuredStrategy | "text";
  readonly outcome: "ok" | ErrorKind | "invalid_output";
  readonly usage: Usage;
  readonly costMicroUsd: number;
  readonly latencyMs: number;
  readonly committed: boolean;
}

export type TenancyMode = "cloud" | "byok" | "local";

export interface InvocationRecord {
  readonly invocationId: string;
  readonly idempotencyKey: Sha256Hex;
  readonly sessionId: string;
  readonly turnId: string;
  readonly taskId: TaskId;
  readonly promptVersion: number;
  readonly templateHash: Sha256Hex;
  readonly inputHash: Sha256Hex;
  readonly requestHash: Sha256Hex;
  readonly outputHash?: Sha256Hex;
  readonly modelId: ModelId;
  readonly modelVersion?: string;
  readonly adapter: string;
  readonly strategy: StructuredStrategy | "text";
  readonly attempts: readonly AttemptRecord[];
  readonly usage: Usage;
  readonly costMicroUsd: number;
  readonly latencyMs: number;
  readonly firstTokenMs?: number;
  readonly degraded: boolean;
  readonly cached: boolean;
  readonly trimmedBlocks: readonly string[];
  readonly tenancyMode: TenancyMode;
}

export type TaskResult<O> =
  | { readonly ok: true; readonly output: O; readonly invocation: InvocationRecord; readonly degraded: boolean; readonly cached: boolean }
  | { readonly ok: false; readonly error: TaskError; readonly invocation: InvocationRecord; readonly committed: boolean };
