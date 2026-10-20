import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { AssembledContext, ContextBlock } from "../domain/context.js";
import { trimContext } from "./fit.js";

const block = (id: string, priority: number, chars: number): ContextBlock => ({
  id, text: "x".repeat(chars), priority, chars, hash: id, eventIds: [], nodeIds: [],
});
const ctx = (...blocks: ContextBlock[]): AssembledContext => ({ blocks });
const idsOf = (c: AssembledContext): string[] => c.blocks.map((b) => b.id);

describe("trimContext", () => {
  const context = ctx(block("a", 5, 100), block("b", 1, 40), block("c", 3, 60));

  it("returns the same context untouched when there is no overflow", () => {
    expect(trimContext(context, 0)).toEqual({ context, trimmed: [] });
    expect(trimContext(context, -5).context).toBe(context);
  });

  it("drops lowest-priority blocks first until the overflow is covered", () => {
    const r = trimContext(context, 41);
    expect(r.trimmed).toEqual(["b", "c"]);
    expect(idsOf(r.context)).toEqual(["a"]);
  });

  it("drops just one block when it covers the overflow exactly", () => {
    const r = trimContext(context, 40);
    expect(r.trimmed).toEqual(["b"]);
    expect(idsOf(r.context)).toEqual(["a", "c"]);
  });

  it("drops everything when the overflow exceeds the total", () => {
    const r = trimContext(context, 10_000);
    expect([...r.trimmed].sort()).toEqual(["a", "b", "c"]);
    expect(r.context.blocks).toEqual([]);
  });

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

  it("frees at least the overflow whenever it is achievable (property)", () => {
    const blocks = fc.array(fc.tuple(fc.nat(10), fc.integer({ min: 1, max: 500 })), { maxLength: 12 });
    fc.assert(
      fc.property(blocks, fc.nat(3000), (specs, overflow) => {
        const c = ctx(...specs.map(([p, n], i) => block(`b${String(i)}`, p, n)));
        const total = specs.reduce((s, [, n]) => s + n, 0);
        const r = trimContext(c, overflow);
        const freed = c.blocks.filter((b) => r.trimmed.includes(b.id)).reduce((s, b) => s + b.chars, 0);
        if (overflow > 0 && overflow <= total) expect(freed).toBeGreaterThanOrEqual(overflow);
        expect(r.context.blocks.length + r.trimmed.length).toBe(c.blocks.length);
      }),
    );
  });
});
