import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { RateLimitStore } from "../ports/rate-limit.js";

// Every RateLimitStore runs this suite. Each case uses its own key, so one store instance can serve the whole suite.
const SPEC = { capacity: 2, refillPerSecond: 1 };
const T0 = 1_000_000;
const freshKey = (): string => `contract:${randomUUID()}`;

export function describeRateLimitContract(name: string, store: () => RateLimitStore): void {
  describe(`${name} rate limit contract`, () => {
    it("gives a new key a full bucket, then denies with a retry hint", async () => {
      const key = freshKey();
      expect(await store().take(key, SPEC, T0)).toEqual({ allowed: true, retryAfterMs: 0 });
      expect(await store().take(key, SPEC, T0)).toEqual({ allowed: true, retryAfterMs: 0 });
      expect(await store().take(key, SPEC, T0)).toEqual({ allowed: false, retryAfterMs: 1000 });
    });

    it("refills with elapsed time and caps at capacity", async () => {
      const key = freshKey();
      await store().take(key, SPEC, T0);
      await store().take(key, SPEC, T0);
      expect((await store().take(key, SPEC, T0 + 1000)).allowed).toBe(true);
      expect((await store().take(key, SPEC, T0 + 1000)).allowed).toBe(false);
      await store().take(key, SPEC, T0 + 100_000);
      await store().take(key, SPEC, T0 + 100_000);
      expect((await store().take(key, SPEC, T0 + 100_000)).allowed).toBe(false);
    });

    it("does not refill when the caller's clock runs behind the stored stamp", async () => {
      const key = freshKey();
      await store().take(key, SPEC, T0);
      await store().take(key, SPEC, T0);
      expect((await store().take(key, SPEC, T0 - 5000)).allowed).toBe(false);
    });

    it("keeps keys independent", async () => {
      const one = { capacity: 1, refillPerSecond: 1 };
      await store().take(freshKey(), one, T0);
      const other = freshKey();
      expect((await store().take(other, one, T0)).allowed).toBe(true);
      expect((await store().take(other, one, T0)).allowed).toBe(false);
    });

    it("lets exactly the capacity through when parallel takes race on one key", async () => {
      const key = freshKey();
      const spec = { capacity: 5, refillPerSecond: 0 };
      const decisions = await Promise.all(
        Array.from({ length: 30 }, () => store().take(key, spec, T0)),
      );
      expect(decisions.filter((decision) => decision.allowed)).toHaveLength(5);
    });
  });
}
