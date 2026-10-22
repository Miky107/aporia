import { describe, expect, it } from "vitest";
import { crosses, routeOf } from "./route.js";

const thesis = { x: 100, y: 40, w: 80, h: 40 };

describe("leader routing", () => {
  it("tells a segment through a box from one beside it", () => {
    expect(crosses({ x: 0, y: 60 }, { x: 300, y: 60 }, thesis)).toBe(true);
    expect(crosses({ x: 0, y: 10 }, { x: 300, y: 10 }, thesis)).toBe(false);
  });

  it("stays straight when nothing is in the way", () => {
    expect(routeOf({ x: 300, y: 20 }, { x: 60, y: 20 }, [thesis], 290)).toHaveLength(2);
  });

  it("bends around a box between the badge and its anchor, and ignores the box it ends on", () => {
    const anchor = { x: 60, y: 60 };
    const own = { x: 20, y: 50, w: 40, h: 20 };
    const points = routeOf({ x: 300, y: 120 }, anchor, [thesis, own], 290);
    expect(points.length).toBeGreaterThan(2);
    const segments = points.slice(1).map((b, i) => [points[i], b] as const);
    expect(segments.some(([a, b]) => a && crosses(a, b, thesis))).toBe(false);
  });

  it("goes over a box that sits between the badge and an anchor at the same height", () => {
    const anchor = { x: 60, y: 60 };
    const own = { x: 0, y: 40, w: 60, h: 40 };
    const points = routeOf({ x: 300, y: 60 }, anchor, [thesis, own], 290);
    expect(points.length).toBeGreaterThan(4);
    const segments = points.slice(1).map((b, i) => [points[i], b] as const);
    expect(segments.some(([a, b]) => a && crosses(a, b, thesis))).toBe(false);
    expect(points.at(-1)).toEqual(anchor);
  });
});
