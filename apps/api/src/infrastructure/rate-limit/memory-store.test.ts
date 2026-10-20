import { describe, expect, it } from "vitest";
import { createMemoryRateLimitStore } from "./memory-store.js";

const spec = { capacity: 2, refillPerSecond: 1 };

describe("createMemoryRateLimitStore", () => {
  it("allows a burst up to capacity then denies with a retry hint", async () => {
    const store = createMemoryRateLimitStore();
    expect((await store.take("a", spec, 0)).allowed).toBe(true);
    expect((await store.take("a", spec, 0)).allowed).toBe(true);
    expect(await store.take("a", spec, 0)).toEqual({ allowed: false, retryAfterMs: 1000 });
  });

  it("refills with elapsed time and caps at capacity", async () => {
    const store = createMemoryRateLimitStore();
    await store.take("a", spec, 0);
    await store.take("a", spec, 0);
    expect((await store.take("a", spec, 1000)).allowed).toBe(true);
    expect((await store.take("a", spec, 1000)).allowed).toBe(false);
    await store.take("a", spec, 100_000);
    await store.take("a", spec, 100_000);
    expect((await store.take("a", spec, 100_000)).allowed).toBe(false);
  });

  it("keeps keys independent", async () => {
    const store = createMemoryRateLimitStore();
    await store.take("a", { capacity: 1, refillPerSecond: 1 }, 0);
    expect((await store.take("b", { capacity: 1, refillPerSecond: 1 }, 0)).allowed).toBe(true);
  });

  it("evicts the least recently used key beyond maxKeys", async () => {
    const one = { capacity: 1, refillPerSecond: 0.001 };
    const store = createMemoryRateLimitStore({ maxKeys: 2 });
    await store.take("a", one, 0);
    await store.take("b", one, 0);
    await store.take("a", one, 0); // touch a: b is now the oldest
    await store.take("c", one, 0); // evicts b
    expect((await store.take("b", one, 0)).allowed).toBe(true); // b was evicted: fresh bucket (evicts a)
    expect((await store.take("c", one, 0)).allowed).toBe(false); // c is still tracked and empty
  });
});
