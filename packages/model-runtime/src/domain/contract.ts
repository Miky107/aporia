import type { Capability } from "./capabilities.js";
import type { Sha256Hex, TaskId, Tier } from "./ids.js";
import type { StructuredStrategy } from "./request.js";

/** Structural shape of a generated prompt contract (codegen supplies the real one later). */
export interface PromptContract {
  readonly taskId: TaskId;
  readonly promptVersion: number;
  readonly templateHash: Sha256Hex;
  readonly costTier: Tier;
  readonly needs: readonly Capability[];
  readonly timeoutMs: number;
  readonly maxTokens: number;
  readonly temperature: number;
  readonly reasoning: "off" | "low" | "default";
  readonly cache: "none" | "by-hash";
  readonly strategy: "auto" | StructuredStrategy;
  /** Template sections with `{{placeholder}}` slots. `system` is the stable cacheable prefix. */
  readonly sections: { readonly system: string; readonly state?: string; readonly user?: string };
}
