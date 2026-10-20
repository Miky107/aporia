import type { MiddlewareHandler } from "hono";
import type { BucketSpec, RateLimitStore } from "../../ports/rate-limit.js";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

export interface NamedBucket {
  readonly name: string;
  readonly spec: BucketSpec;
}

export interface RateLimitOptions {
  readonly store: RateLimitStore;
  readonly buckets: readonly NamedBucket[];
  readonly nowMs?: () => number;
}

export function buildUserBuckets(rateLimit: { readonly perMinute: number; readonly perHour: number }): readonly NamedBucket[] {
  return [
    { name: "minute", spec: { capacity: rateLimit.perMinute, refillPerSecond: rateLimit.perMinute / 60 } },
    { name: "hour", spec: { capacity: rateLimit.perHour, refillPerSecond: rateLimit.perHour / 3600 } },
  ];
}

function rateLimited(retryAfterMs: number): HttpProblem {
  const seconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
  return new HttpProblem(
    { status: 429, code: "rate-limited", title: "Too many requests" },
    "Rate limit exceeded; retry later",
    [],
    { "retry-after": String(seconds) },
  );
}

/**
 * Per-learner token buckets; must run after auth. Buckets are taken sequentially, so when a later
 * bucket denies, tokens already taken from earlier buckets stay consumed (the request still counts as an attempt).
 */
export function rateLimit(options: RateLimitOptions): MiddlewareHandler<AppEnv> {
  const now = options.nowMs ?? Date.now;
  return async (c, next) => {
    const userId = c.get("userId");
    let retryAfterMs = 0;
    let denied = false;
    for (const { name, spec } of options.buckets) {
      const decision = await options.store.take(`${name}:${userId}`, spec, now());
      if (!decision.allowed) {
        denied = true;
        retryAfterMs = Math.max(retryAfterMs, decision.retryAfterMs);
      }
    }
    if (denied) throw rateLimited(retryAfterMs);
    await next();
  };
}
