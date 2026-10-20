import type { RuntimeError } from "../domain/errors.js";

export type RetryDecision = { readonly retry: true; readonly delayMs: number } | { readonly retry: false };

export interface RetryInput {
  readonly error: RuntimeError;
  readonly retriesUsed: number;
  readonly remainingMs: number;
  readonly p50FirstTokenMs: number;
  readonly defaultBackoffMs: number;
}

const MAX_TRANSPORT_RETRIES = 1;

/**
 * One transport retry per model, only if the deadline still leaves room for a first token after the wait
 * (`Retry-After` is honored but never allowed to cross the deadline).
 */
export function decideRetry(i: RetryInput): RetryDecision {
  if (!i.error.retryable || i.retriesUsed >= MAX_TRANSPORT_RETRIES) return { retry: false };
  const delayMs = i.error.retryAfterMs ?? i.defaultBackoffMs;
  return i.remainingMs - delayMs > i.p50FirstTokenMs ? { retry: true, delayMs } : { retry: false };
}
