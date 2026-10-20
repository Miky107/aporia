import type { Sha256Hex } from "./ids.js";
import type { TenancyMode } from "./result.js";

export interface ContextBlock {
  readonly id: string;
  readonly text: string;
  readonly priority: number;
  readonly chars: number;
  readonly hash: Sha256Hex;
  readonly eventIds: readonly string[];
  readonly nodeIds: readonly string[];
}
export interface AssembledContext { readonly blocks: readonly ContextBlock[] }

export interface BudgetView {
  readonly limitMicroUsd: number | null;
  readonly spentMicroUsd: number;
  readonly reservedMicroUsd: number;
}

export interface RunContext {
  readonly sessionId: string;
  readonly turnId: string;
  readonly traceparent?: string;
  readonly assembled: AssembledContext;
  readonly signal: AbortSignal;
  readonly tenancy: { readonly mode: TenancyMode; readonly privacy: "cloud" | "local_only"; readonly budget: BudgetView };
  readonly aiMode: "live" | "recorded" | "cache-only";
}
