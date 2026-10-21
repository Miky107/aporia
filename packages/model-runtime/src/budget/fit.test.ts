import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { AssembledContext, ContextBlock } from "../domain/context.js";
import { trimContext } from "./fit.js";

const block = (id: string, priority: number, chars: number): ContextBlock => ({
  id,
  text: "x".repeat(chars),
  priority,
  chars,
  hash: id,
  eventIds: [],
  nodeIds: [],
});
const ctx = (...blocks: ContextBlock[]): AssembledContext => ({ blocks });
const idsOf = (c: AssembledContext): string[] => c.blocks.map((b) => b.id);
const context = ctx(block("a", 5, 100), block("b", 1, 40), block("c", 3, 60));

describe("trimContext — priority and overflow", () => {
  it("returns the same context untouched when there is no overflow", () => {
    expect(trimContext(context, 0)).toEqual({ context, trimmed: [] });
    expect(trimContext(context, -5).context).toBe(context);
  });

  it("drops the highest priority number first until the overflow is covered", () => {
    const r = trimContext(context, 41);
    expect(r.trimmed).toEqual(["a"]);
    expect(idsOf(r.context)).toEqual(["b", "c"]);
  });

  it("drops just one block when it covers the overflow exactly", () => {
    const r = trimContext(context, 100);
    expect(r.trimmed).toEqual(["a"]);
    expect(idsOf(r.context)).toEqual(["b", "c"]);
  });

  it("moves on to the next priority when one block is not enough", () => {
    const r = trimContext(context, 101);
    expect(r.trimmed).toEqual(["a", "c"]);
    expect(idsOf(r.context)).toEqual(["b"]);
  });

  it("never trims priority 0, even when that leaves the overflow uncovered", () => {
    const r = trimContext(ctx(block("k", 0, 500), block("a", 2, 10)), 100);
    expect(r.trimmed).toEqual(["a"]);
    expect(idsOf(r.context)).toEqual(["k"]);
  });

  it("drops everything when the overflow exceeds the total", () => {
    const r = trimContext(context, 10_000);
    expect([...r.trimmed].sort()).toEqual(["a", "b", "c"]);
    expect(r.context.blocks).toEqual([]);
  });
});

describe("trimContext — stability, purity and invariants", () => {
  it("is stable for equal priorities and keeps surviving order", () => {
    const c = ctx(block("x", 1, 10), block("y", 1, 10), block("z", 1, 10));
    const r = trimContext(c, 15);
    expect(r.trimmed).toEqual(["x", "y"]);
    expect(idsOf(r.context)).toEqual(["z"]);
  });

  it("does not mutate the input", () => {
    const before = idsOf(context);
    trimContext(context, 50);
    expect(idsOf(context)).toEqual(before);
  });

  it("frees at least the overflow whenever it is achievable, and never priority 0 (property)", () => {
    const blocks = fc.array(fc.tuple(fc.nat(10), fc.integer({ min: 1, max: 500 })), {
      maxLength: 12,
    });
    fc.assert(
      fc.property(blocks, fc.nat(3000), (specs, overflow) => {
        const c = ctx(...specs.map(([p, n], i) => block(`b${String(i)}`, p, n)));
        const trimmable = specs.reduce((s, [p, n]) => (p > 0 ? s + n : s), 0);
        const r = trimContext(c, overflow);
        const freed = c.blocks
          .filter((b) => r.trimmed.includes(b.id))
          .reduce((s, b) => s + b.chars, 0);
        if (overflow > 0 && overflow <= trimmable) expect(freed).toBeGreaterThanOrEqual(overflow);
        expect(
          c.blocks.filter((b) => b.priority === 0).every((b) => !r.trimmed.includes(b.id)),
        ).toBe(true);
        expect(r.context.blocks.length + r.trimmed.length).toBe(c.blocks.length);
      }),
    );
  });
});
