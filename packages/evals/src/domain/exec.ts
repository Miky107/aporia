/** Where an outcome came from. */
export type ExecSource = "fixture" | "replay" | "runtime";

export interface ExecUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/** What one task execution reports besides its output (R-09 section 4, TaskExecutor v2). */
export interface ExecMeta {
  readonly providerProfile: string;
  readonly modelId: string;
  readonly promptVersion: number | null;
  readonly templateHash: string | null;
  /** Structured-output strategy that produced the output (`json-schema-strict`, `forced-tool`, `text`, ...). */
  readonly structuredTier: string | null;
  /** True when the first attempt failed validation and a repair attempt produced the output. */
  readonly repaired: boolean;
  readonly usage: ExecUsage;
  readonly costMicroUsd: number;
  readonly latencyMs: number;
  readonly ttftMs: number | null;
  readonly source: ExecSource;
}

/** The output plus the measurements that budgets and reports need. */
export interface ExecOutcome {
  readonly output: unknown;
  readonly meta: ExecMeta;
}

/** Meta for sources that never call a model (fixtures): zero usage, zero latency. */
export function offlineMeta(source: ExecSource, profile = "offline"): ExecMeta {
  return {
    providerProfile: profile,
    modelId: source,
    promptVersion: null,
    templateHash: null,
    structuredTier: null,
    repaired: false,
    usage: { inputTokens: 0, outputTokens: 0 },
    costMicroUsd: 0,
    latencyMs: 0,
    ttftMs: null,
    source,
  };
}
