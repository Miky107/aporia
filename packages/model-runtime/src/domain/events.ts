import type { ErrorKind, RuntimeError } from "./errors.js";
import type { JsonValue } from "./json.js";
import type { ModelId } from "./ids.js";
import type { StructuredStrategy } from "./request.js";
import type { TaskResult } from "./result.js";
import type { Usage } from "./usage.js";

export type ProviderEvent =
  | { readonly type: "start"; readonly responseId?: string; readonly modelVersion?: string }
  | { readonly type: "text-delta"; readonly text: string }
  | { readonly type: "json-delta"; readonly text: string }
  | { readonly type: "reasoning-delta"; readonly chars: number }
  | { readonly type: "usage"; readonly usage: Usage; readonly reportedCostMicroUsd?: number }
  | { readonly type: "finish"; readonly reason: "stop" | "length" | "refusal" | "content-filter" | "aborted" }
  | { readonly type: "error"; readonly error: RuntimeError };

export type RuntimeEvent<O> =
  | { readonly type: "attempt"; readonly n: number; readonly modelId: ModelId; readonly strategy: StructuredStrategy | "text" }
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "partial"; readonly pointer: string; readonly value: JsonValue }
  | { readonly type: "retry" | "fallback" | "repair"; readonly reason: ErrorKind | "invalid_output"; readonly toModelId?: ModelId }
  | { readonly type: "usage"; readonly usage: Usage; readonly costMicroUsd: number }
  | { readonly type: "done"; readonly result: TaskResult<O> };
