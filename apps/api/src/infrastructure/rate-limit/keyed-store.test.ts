import { describe, expect, it, vi } from "vitest";
import type { BucketSpec, RateLimitStore } from "../../ports/rate-limit.js";
import { keyedRateLimitStore } from "./keyed-store.js";
import { createMemoryRateLimitStore } from "./memory-store.js";

const SPEC: BucketSpec = { capacity: 2, refillPerSecond: 1 };
const NOW = 1_000_000;
const DIGEST = /^[0-9a-f]{64}$/u;

function recording(inner: RateLimitStore) {
  const take = vi.fn(inner.take.bind(inner));
  return { store: { take }, take };
}

describe("keyedRateLimitStore", () => {
  it("passes only hex digests of the logical key to the inner store", async () => {
    const spy = recording(createMemoryRateLimitStore());
    const store = keyedRateLimitStore(spy.store, "s".repeat(32));
    await store.take("login:user:learner-1", SPEC, NOW);
    const sent = spy.take.mock.calls[0]?.[0] ?? "";
    expect(sent).toMatch(DIGEST);
    expect(sent).not.toContain("learner-1");
    expect(sent).not.toContain("login");
  });

  it("derives different keys from different secrets, so the same client maps to unrelated buckets", async () => {
    const first = recording(createMemoryRateLimitStore());
    const second = recording(createMemoryRateLimitStore());
    await keyedRateLimitStore(first.store, "a".repeat(32)).take("ip:203.0.113.9", SPEC, NOW);
    await keyedRateLimitStore(second.store, "b".repeat(32)).take("ip:203.0.113.9", SPEC, NOW);
    expect(first.take.mock.calls[0]?.[0]).not.toBe(second.take.mock.calls[0]?.[0]);
  });

  it("keeps the same digest for the same key, so capacity is still enforced", async () => {
    const store = keyedRateLimitStore(createMemoryRateLimitStore(), "s".repeat(32));
    expect((await store.take("ip:203.0.113.9", SPEC, NOW)).allowed).toBe(true);
    expect((await store.take("ip:203.0.113.9", SPEC, NOW)).allowed).toBe(true);
    expect((await store.take("ip:203.0.113.9", SPEC, NOW)).allowed).toBe(false);
  });

  it("keeps distinct logical keys in distinct buckets", async () => {
    const store = keyedRateLimitStore(createMemoryRateLimitStore(), "s".repeat(32));
    await store.take("ip:203.0.113.9", SPEC, NOW);
    await store.take("ip:203.0.113.9", SPEC, NOW);
    expect((await store.take("ip:198.51.100.1", SPEC, NOW)).allowed).toBe(true);
  });
});
