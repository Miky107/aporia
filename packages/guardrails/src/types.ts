// Core contracts of the guardrails layer (R-08 §9). Pure, I/O-free, vendor-free.
import type { GuardrailsConfig, Mode } from "./config/schema.js";
import type { MetricSample } from "./metrics.js";

export type Verdict = "pass" | "flag" | "block";
export type FallbackKind = "text" | "repair" | "degrade_scene" | "ask" | "crisis" | "close_moment" | "drop_material";

/** Namespaced guard id, e.g. "IN-07", "OUT-09.stream". The base id (before the dot) carries the mode. */
export type GuardId = string;

/** Outcome of one guard. A guard that rewrites its input reports `flag` with a changed `value`. */
export interface GuardResult<T> {
  readonly verdict: Verdict;
  readonly value: T;
  readonly reasons: readonly string[];
  readonly metrics: readonly MetricSample[];
  readonly fallback?: FallbackKind;
}

export interface Guard<TIn, TOut = TIn> {
  readonly id: GuardId;
  check(input: TIn, ctx: GuardContext): GuardResult<TOut>;
}

/** Incremental guard state; memory is O(holdBack + lexicon), cost O(chunk). */
export interface StreamGuardState {
  feed(chunk: string): GuardResult<string>;
  end(): GuardResult<string>;
}

/** `holdBack` = characters the pipeline must withhold from the consumer so a late detection can still block. */
export interface StreamGuard {
  readonly id: GuardId;
  readonly holdBack: number;
  start(ctx: GuardContext): StreamGuardState;
}

/** Neutral capability facts (ADR-034); never a vendor name. */
export interface GuardCapabilities {
  readonly locality: "local" | "cloud";
  readonly zdr: boolean;
  readonly structuredOutput: "native" | "tool" | "prompted";
  readonly reasoning: boolean;
  readonly streaming: boolean;
}

export type ConsentKind = "guardian_consent" | "provider_without_zdr" | "mcp_server" | "debug_consent" | "data_for_evals";

export type MomentState = "awaiting_prediction" | "predicted" | "revealed" | "closed";

export type ExpectedAnswer =
  | { readonly kind: "direction"; readonly value: "up" | "down" | "same"; readonly allowedLiterals?: readonly number[] }
  | { readonly kind: "value"; readonly value: number; readonly tolerance?: number; readonly allowedLiterals?: readonly number[] }
  | { readonly kind: "interval"; readonly value: readonly [number, number]; readonly tolerance?: number; readonly allowedLiterals?: readonly number[] }
  | { readonly kind: "shape"; readonly value: string; readonly allowedLiterals?: readonly number[] };

/** Port for budget / rate counters (DIP). Implementations own persistence. */
export interface Counters {
  peek(key: string): number;
  add(key: string, delta: number): number;
}

export interface Clock {
  nowMs(): number;
}

export interface GuardrailsPolicy {
  readonly config: GuardrailsConfig;
  modeOf(id: GuardId): Mode;
  isPinned(id: GuardId): boolean;
}

export interface GuardContext {
  /** Language of the turn (BCP-47 base code). Absent = unknown: language-keyed lexicons merge every language; unsupported falls back to `en`. */
  readonly lang?: string;
  readonly caps: GuardCapabilities;
  readonly learner: { readonly minor: boolean; readonly consents: ReadonlySet<ConsentKind> };
  readonly moment?: { readonly state: MomentState; readonly expected?: ExpectedAnswer; readonly momentIds?: ReadonlySet<string> };
  readonly policy: GuardrailsPolicy;
  readonly counters: Counters;
  readonly clock: Clock;
}
