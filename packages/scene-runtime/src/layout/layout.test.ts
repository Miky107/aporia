import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LayoutSchema } from "../spec-extensions.js";
import { LayoutError, computeRegions, placeLabels, regionTransform, type Box, type LabelRequest } from "./index.js";

const mk = (input: unknown) => LayoutSchema.parse(input);
const regions = [{ id: "a", primitives: ["pa"] }, { id: "b", primitives: ["pb"] }];
const overlap = (p: Box, q: Box) => p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;

describe("computeRegions", () => {
  it("gives no boxes without a layout and one box for one region", () => {
    expect(computeRegions(undefined, 400, 300).size).toBe(0);
    expect(computeRegions(mk({ regions: [regions[0]] }), 400, 300).size).toBe(1);
  });

  it("splits a row with a 16 px gutter", () => {
    const m = computeRegions(mk({ regions, arrange: "row" }), 416, 300);
    expect(m.get("a")).toEqual({ x: 0, y: 0, width: 200, height: 300 });
    expect(m.get("b")).toEqual({ x: 216, y: 0, width: 200, height: 300 });
    expect(regionTransform(m.get("b") as Box)).toBe("translate(216,0)");
  });

  it("splits a column and shares one canvas for single", () => {
    const col = computeRegions(mk({ regions, arrange: "column" }), 400, 316);
    expect(col.get("b")).toEqual({ x: 0, y: 166, width: 400, height: 150 });
    const st = computeRegions(mk({ regions, arrange: "single" }), 400, 300);
    expect(st.get("a")).toEqual(st.get("b"));
  });

  it("applies constraints", () => {
    const l = mk({ regions, constraints: [{ a: "b", rel: "below", b: "a", gap: 20 }] });
    const m = computeRegions(l, 400, 320);
    expect(m.get("a")).toEqual({ x: 0, y: 0, width: 400, height: 150 });
    expect(m.get("b")?.y).toBe(170);
    const r = computeRegions(mk({ regions, constraints: [{ a: "a", rel: "rightOf", b: "b" }] }), 416, 300);
    expect(r.get("a")?.x).toBeGreaterThan(r.get("b")?.x ?? 0);
  });

  it("throws LayoutError on cycles, self references and conflicts", () => {
    const cyc = mk({ regions, constraints: [{ a: "a", rel: "below", b: "b" }, { a: "b", rel: "below", b: "a" }] });
    expect(() => computeRegions(cyc, 400, 400)).toThrow(LayoutError);
    const self = mk({ regions, constraints: [{ a: "a", rel: "alignX", b: "a" }] });
    expect(() => computeRegions(self, 400, 400)).toThrow(LayoutError);
    const conflict = mk({ regions, constraints: [{ a: "a", rel: "below", b: "b" }, { a: "a", rel: "alignY", b: "b" }] });
    expect(() => computeRegions(conflict, 400, 400)).toThrow(LayoutError);
  });

  it("keeps boxes inside bounds", () => {
    const rel = fc.constantFrom("below", "above", "rightOf", "leftOf", "alignX", "alignY");
    fc.assert(
      fc.property(
        fc.tuple(fc.integer({ min: 1, max: 1200 }), fc.integer({ min: 1, max: 1200 })),
        fc.constantFrom("row", "column", "single"), rel, fc.integer({ min: 0, max: 500 }),
        ([w, h], arrange, r, gap) => {
          const l = mk({ regions, arrange, constraints: [{ a: "b", rel: r, b: "a", gap }] });
          for (const box of computeRegions(l, w, h).values()) {
            expect(Number.isInteger(box.x) && Number.isInteger(box.y)).toBe(true);
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(w);
            expect(box.y + box.height).toBeLessThanOrEqual(h);
          }
        },
      ),
    );
  });
});

describe("placeLabels", () => {
  const bounds: Box = { x: 0, y: 0, width: 2000, height: 2000 };
  const req = (id: string, x: number, y: number, priority?: number): LabelRequest => ({ id, anchor: { x, y }, width: 40, height: 14, ...(priority === undefined ? {} : { priority }) });

  it("places to the right first and avoids obstacles", () => {
    const [p] = placeLabels([req("a", 100, 100)], [], bounds);
    expect(p).toMatchObject({ candidate: 0, collides: false, x: 104 });
    const [q] = placeLabels([req("a", 100, 100)], [{ x: 100, y: 80, width: 60, height: 40 }], bounds);
    expect(q?.candidate).not.toBe(0);
    expect(q?.collides).toBe(false);
  });

  it("clamps into bounds and falls back to least overlap", () => {
    const tight: Box = { x: 0, y: 0, width: 50, height: 20 };
    const [p] = placeLabels([req("a", 49, 10)], [{ x: 0, y: 0, width: 50, height: 20 }], tight);
    expect(p?.collides).toBe(true);
    expect(p?.x).toBeGreaterThanOrEqual(0);
    expect((p?.x ?? 0) + 40).toBeLessThanOrEqual(50);
  });

  it("never overlaps when space exists", () => {
    // Anchors at least one cell apart: identical anchors can legitimately exhaust the 8 candidates.
    const cell = fc.record({ cx: fc.integer({ min: 0, max: 17 }), cy: fc.integer({ min: 0, max: 17 }) });
    const anchors = fc
      .uniqueArray(cell, { selector: (c) => `${String(c.cx)},${String(c.cy)}`, minLength: 1, maxLength: 12 })
      .map((cells) => cells.map((c) => ({ x: 100 + c.cx * 100, y: 100 + c.cy * 100 })));
    fc.assert(
      fc.property(anchors, (as) => {
        const out = placeLabels(as.map((a, i) => req(`l${String(i)}`, a.x, a.y)), [], bounds);
        const boxes = out.map((o) => ({ x: o.x, y: o.y, width: 40, height: 14 }));
        expect(out.every((o) => !o.collides)).toBe(true);
        for (const [i, p] of boxes.entries()) for (const q of boxes.slice(i + 1)) expect(overlap(p, q)).toBe(false);
      }),
    );
  });

  it("is deterministic and ordered by priority then id", () => {
    const rs = [req("b", 50, 50), req("a", 50, 50), req("c", 50, 50, 5)];
    const one = placeLabels(rs, [], bounds);
    expect(placeLabels([...rs].reverse(), [], bounds)).toEqual(one);
    expect(one.map((o) => o.id)).toEqual(["c", "a", "b"]);
  });

  it("places 2000 labels within a loose budget", () => {
    const rs = Array.from({ length: 2000 }, (_, i) => req(`l${String(i)}`, (i * 37) % 2000, (i * 91) % 2000));
    const t = performance.now();
    placeLabels(rs, [], bounds);
    expect(performance.now() - t).toBeLessThan(200);
  });
});
