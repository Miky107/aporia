import { describe, expect, it } from "vitest";
import type { ResponseKey } from "../ports/stores.js";
import { createMemoryResponseCache } from "./memory-response-cache.js";

const resp = (n: number) => ({
  output: { n },
  events: [{ type: "text" as const, text: String(n) }],
});
const key = (requestHash: string, model = "m1"): ResponseKey => ({
  taskId: "t",
  promptVersion: 1,
  templateHash: "a".repeat(64),
  requestHash,
  model,
  deterministic: true,
});

describe("memory response cache", () => {
  it("returns undefined on a miss and the stored response on a hit", async () => {
    const cache = createMemoryResponseCache();
    expect(await cache.get(key("h"))).toBeUndefined();
    await cache.set(key("h"), { ...resp(1), modelVersion: "v1" });
    expect(await cache.get(key("h"))).toEqual({ ...resp(1), modelVersion: "v1" });
  });

  it("separates entries by model and by prompt version", async () => {
    const cache = createMemoryResponseCache();
    await cache.set(key("h", "m1"), resp(1));
    expect(await cache.get(key("h", "m2"))).toBeUndefined();
    expect(await cache.get({ ...key("h"), promptVersion: 2 })).toBeUndefined();
  });

  it("evicts the oldest entry past capacity", async () => {
    const cache = createMemoryResponseCache(2);
    await cache.set(key("a"), resp(1));
    await cache.set(key("b"), resp(2));
    await cache.set(key("c"), resp(3));
    expect(await cache.get(key("a"))).toBeUndefined();
    expect(await cache.get(key("c"))).toEqual(resp(3));
  });

  it("refreshes recency on get", async () => {
    const cache = createMemoryResponseCache(2);
    await cache.set(key("a"), resp(1));
    await cache.set(key("b"), resp(2));
    await cache.get(key("a"));
    await cache.set(key("c"), resp(3));
    expect(await cache.get(key("b"))).toBeUndefined();
    expect(await cache.get(key("a"))).toEqual(resp(1));
  });

  it("overwrites an existing key", async () => {
    const cache = createMemoryResponseCache();
    await cache.set(key("a"), resp(1));
    await cache.set(key("a"), resp(2));
    expect(await cache.get(key("a"))).toEqual(resp(2));
  });
});
