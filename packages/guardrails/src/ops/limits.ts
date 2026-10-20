// OP-05 call limits per turn, OP-06 concurrency, OP-07 token-bucket rate limit.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { block, pass } from "../results.js";
import type { Counters, Guard } from "../types.js";

export interface TurnCalls {
  readonly aiCalls: number;
  readonly repairs: number;
}

export const callLimitGuard = (cfg: GuardrailsConfig): Guard<TurnCalls> =>
  defineGuard("OP-05", (c) => {
    const reasons = [
      ...(c.aiCalls >= cfg.budgets.maxAiCallsPerTurn ? ["ai_call_limit"] : []),
      ...(c.repairs > cfg.budgets.maxRepairs ? ["repair_limit"] : []),
    ];
    return reasons.length === 0 ? pass(c) : block(c, { reasons, fallback: "text" });
  });

export interface Concurrency {
  readonly turnActive: boolean;
  readonly activeStreams: number;
}

export const concurrencyGuard = (cfg: GuardrailsConfig): Guard<Concurrency> =>
  defineGuard("OP-06", (c) => {
    const reasons = [
      ...(c.turnActive ? ["turn_active"] : []),
      ...(c.activeStreams >= cfg.rateLimit.streamsPerUser ? ["too_many_streams"] : []),
    ];
    return reasons.length === 0 ? pass(c) : block(c, { reasons });
  });

export interface RateRequest {
  /** User id, or ip+device fingerprint for anonymous sessions. */
  readonly subject: string;
  readonly anonymous: boolean;
}

interface Bucket {
  readonly name: string;
  readonly capacity: number;
  readonly windowMs: number;
}

/** Takes one token; refill is continuous. State lives in two counters (tokens, last refill timestamp). */
function take(counters: Counters, key: string, b: Bucket, now: number): boolean {
  const tsKey = `${key}:ts`;
  const last = counters.peek(tsKey);
  const stored = counters.peek(key);
  const tokens = last === 0 ? b.capacity : Math.min(b.capacity, stored + ((now - last) * b.capacity) / b.windowMs);
  const granted = tokens >= 1;
  counters.add(key, (granted ? tokens - 1 : tokens) - stored);
  counters.add(tsKey, now - last);
  return granted;
}

const MINUTE = 60_000;
const HOUR = 3_600_000;

const bucketsFor = (cfg: GuardrailsConfig, anonymous: boolean): readonly Bucket[] =>
  anonymous
    ? [{ name: "minute", capacity: cfg.rateLimit.anonymous.perMinute, windowMs: MINUTE }]
    : [
        { name: "minute", capacity: cfg.rateLimit.perUser.perMinute, windowMs: MINUTE },
        { name: "hour", capacity: cfg.rateLimit.perUser.perHour, windowMs: HOUR },
      ];

export const rateLimitGuard = (cfg: GuardrailsConfig): Guard<RateRequest> =>
  defineGuard("OP-07", (r, ctx) => {
    const now = Math.max(1, Math.floor(ctx.clock.nowMs()));
    const denied = bucketsFor(cfg, r.anonymous)
      .filter((b) => !take(ctx.counters, `rl:${r.subject}:${b.name}`, b, now))
      .map((b) => `rate_limited:${b.name}`);
    return denied.length === 0 ? pass(r) : block(r, { reasons: denied });
  });
