import { describe, expect, it } from "vitest";
import { describeRateLimitContract } from "../../test-support/rate-limit-contract.js";
import { createMemoryRateLimitStore } from "./memory-store.js";

const shared = createMemoryRateLimitStore();
describeRateLimitContract("memory store", () => shared);

describe("createMemoryRateLimitStore", () => {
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
