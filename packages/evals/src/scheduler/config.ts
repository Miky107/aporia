export interface SchedulerConfig {
  readonly concurrency: number;
  readonly timeoutMs: number;
}

export const DEFAULT_CONCURRENCY = 4;
export const DEFAULT_TIMEOUT_MS = 60_000;

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return raw !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;
}

/** Reads APORIA_EVALS_CONCURRENCY (default 4) and APORIA_EVALS_TIMEOUT_MS (default 60000). */
export function schedulerFromEnv(env: Readonly<Record<string, string | undefined>>): SchedulerConfig {
  return {
    concurrency: positiveInt(env["APORIA_EVALS_CONCURRENCY"], DEFAULT_CONCURRENCY),
    timeoutMs: positiveInt(env["APORIA_EVALS_TIMEOUT_MS"], DEFAULT_TIMEOUT_MS),
  };
}
