/** First retry waits about one second; the ceiling doubles per attempt up to ten minutes. */
export const RETRY_BASE_MS = 1_000;
export const RETRY_CAP_MS = 600_000;

/**
 * Delay before the next attempt after `attempt` failed attempts (1-based). Equal jitter: half of the capped exponential
 * ceiling is kept, the other half is random, so retries of many jobs spread out without ever running immediately.
 */
export function retryDelayMs(attempt: number, random: () => number): number {
  const exponent = Math.min(Math.max(0, attempt - 1), 30);
  const ceiling = Math.min(RETRY_CAP_MS, RETRY_BASE_MS * 2 ** exponent);
  const half = ceiling / 2;
  return Math.round(half + random() * half);
}
