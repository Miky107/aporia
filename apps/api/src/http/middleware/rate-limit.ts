import type { Context, MiddlewareHandler } from "hono";
import type { BucketSpec, RateLimitStore } from "../../ports/rate-limit.js";
import { clientInfo } from "../client-info.js";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

export interface NamedBucket {
  readonly name: string;
  readonly spec: BucketSpec;
}

/** The subject a bucket counts against. Undefined means the request is not limited (the route decides on access). */
export type SubjectKey = (c: Context<AppEnv>) => string | undefined;

export interface RateLimitOptions {
  readonly store: RateLimitStore;
  readonly buckets: readonly NamedBucket[];
  readonly nowMs?: () => number;
  /** Defaults to the principal. Public routes pass `clientKey`. */
  readonly key?: SubjectKey;
}

/** Keys principal routes by account. Anonymous requests are not counted here; the route answers 401. */
export const principalKey: SubjectKey = (c) => {
  const principal = c.get("principal");
  return principal === undefined ? undefined : `user:${principal.userId}`;
};

/** Keys public routes by client address. Without any address header every such caller shares one bucket. */
export const clientKey: SubjectKey = (c) => `ip:${clientInfo(c).ip ?? "unknown"}`;

export function buildUserBuckets(rateLimit: {
  readonly perMinute: number;
  readonly perHour: number;
}): readonly NamedBucket[] {
  return [
    {
      name: "minute",
      spec: { capacity: rateLimit.perMinute, refillPerSecond: rateLimit.perMinute / 60 },
    },
    {
      name: "hour",
      spec: { capacity: rateLimit.perHour, refillPerSecond: rateLimit.perHour / 3600 },
    },
  ];
}

/** Per-client buckets for public auth routes (signup, login, reset, OAuth). Per-account lockout is separate. */
export function buildAuthBuckets(): readonly NamedBucket[] {
  return [
    { name: "auth-minute", spec: { capacity: 20, refillPerSecond: 20 / 60 } },
    { name: "auth-hour", spec: { capacity: 200, refillPerSecond: 200 / 3600 } },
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
 * Token buckets per subject. Buckets are taken sequentially, so when a later bucket denies, tokens already taken from
 * earlier buckets stay consumed (the request still counts as an attempt).
 */
export function rateLimit(options: RateLimitOptions): MiddlewareHandler<AppEnv> {
  const now = options.nowMs ?? Date.now;
  const subjectOf = options.key ?? principalKey;
  return async (c, next) => {
    const subject = subjectOf(c);
    if (subject === undefined) return next();
    let retryAfterMs = 0;
    let denied = false;
    for (const { name, spec } of options.buckets) {
      const decision = await options.store.take(`${name}:${subject}`, spec, now());
      if (!decision.allowed) {
        denied = true;
        retryAfterMs = Math.max(retryAfterMs, decision.retryAfterMs);
      }
    }
    if (denied) throw rateLimited(retryAfterMs);
    await next();
  };
}
