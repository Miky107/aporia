export interface Clock {
  now(): number;
  /** Resolves `"elapsed"` after `ms`, or `"aborted"` as soon as the signal fires. Never rejects. */
  sleep(ms: number, signal?: AbortSignal): Promise<"elapsed" | "aborted">;
}
