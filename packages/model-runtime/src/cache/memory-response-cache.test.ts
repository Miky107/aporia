import { describe, expect, it } from "vitest";
import { createMemoryResponseCache } from "./memory-response-cache.js";

const resp = (n: number) => ({ output: { n }, events: [{ type: "text" as const, text: String(n) }] });

describe("memory response cache", () => {
  it("returns undefined on a miss and the stored response on a hit", async () => {
    const cache = createMemoryResponseCache();
    expect(await cache.get("h")).toBeUndefined();
    await cache.set("h", { ...resp(1), modelVersion: "v1" });
    expect(await cache.get("h")).toEqual({ ...resp(1), modelVersion: "v1" });
  });

  it("evicts the oldest entry past capacity", async () => {
    const cache = createMemoryResponseCache(2);
    await cache.set("a", resp(1));
    await cache.set("b", resp(2));
    await cache.set("c", resp(3));
    expect(await cache.get("a")).toBeUndefined();
    expect(await cache.get("c")).toEqual(resp(3));
  });

  it("refreshes recency on get", async () => {
    const cache = createMemoryResponseCache(2);
    await cache.set("a", resp(1));
    await cache.set("b", resp(2));
    await cache.get("a");
    await cache.set("c", resp(3));
    expect(await cache.get("b")).toBeUndefined();
    expect(await cache.get("a")).toEqual(resp(1));
  });

  it("overwrites an existing hash", async () => {
    const cache = createMemoryResponseCache();
    await cache.set("a", resp(1));
    await cache.set("a", resp(2));
    expect(await cache.get("a")).toEqual(resp(2));
  });
});
