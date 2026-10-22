import { describe, expect, it } from "vitest";
import { LayoutSchema } from "../spec-extensions.js";
import { computeRegions } from "./index.js";

const mk = (input: unknown) => LayoutSchema.parse(input);

describe("computeRegions weights and groups", () => {
  it("sizes slices in proportion to their weights", () => {
    const m = computeRegions(
      mk({
        arrange: "column",
        regions: [
          { id: "a", primitives: ["pa"], weight: 3 },
          { id: "b", primitives: ["pb"] },
        ],
      }),
      400,
      416,
    );
    expect(m.get("a")).toEqual({ x: 0, y: 0, width: 400, height: 300 });
    expect(m.get("b")).toEqual({ x: 0, y: 316, width: 400, height: 100 });
  });

  it("puts a row inside a column for regions that share a group", () => {
    const m = computeRegions(
      mk({
        arrange: "column",
        regions: [
          { id: "top", primitives: ["t"] },
          { id: "left", primitives: ["l"], group: "pair" },
          { id: "right", primitives: ["r"], group: "pair", weight: 2 },
        ],
      }),
      416,
      316,
    );
    expect(m.get("top")).toEqual({ x: 0, y: 0, width: 416, height: 100 });
    expect(m.get("left")).toEqual({ x: 0, y: 116, width: 133, height: 200 });
    expect(m.get("right")).toEqual({ x: 149, y: 116, width: 267, height: 200 });
  });

  it("keeps equal slices without weights", () => {
    const m = computeRegions(
      mk({
        arrange: "row",
        regions: [
          { id: "a", primitives: ["pa"] },
          { id: "b", primitives: ["pb"] },
        ],
      }),
      416,
      300,
    );
    expect(m.get("a")?.width).toBe(200);
    expect(m.get("b")?.x).toBe(216);
  });
});

describe("computeRegions content heights", () => {
  const two = mk({
    arrange: "column",
    regions: [
      { id: "text", primitives: ["t"] },
      { id: "plot", primitives: ["p"] },
    ],
  });

  it("gives stacked text the height it needs and the rest to what fills", () => {
    const m = computeRegions(two, 400, 416, (id) => (id === "text" ? 120 : undefined));
    expect(m.get("text")?.height).toBe(120);
    expect(m.get("plot")).toEqual({ x: 0, y: 136, width: 400, height: 280 });
  });

  it("shares the height in proportion to need when every region is measured", () => {
    const m = computeRegions(two, 400, 416, (id) => (id === "text" ? 100 : 300));
    expect(m.get("text")?.height).toBe(100);
    expect(m.get("plot")?.height).toBe(300);
  });

  it("stacks a narrow row whose content would be cut, and keeps it when it fits", () => {
    const row = mk({
      arrange: "row",
      regions: [
        { id: "a", primitives: ["t"] },
        { id: "b", primitives: ["u"] },
      ],
    });
    const tall = computeRegions(row, 390, 360, (_, w) => (w < 300 ? 500 : 150));
    expect(tall.get("a")).toMatchObject({ x: 0, y: 0, width: 390 });
    expect(tall.get("b")?.y).toBeGreaterThan(0);
    const short = computeRegions(row, 390, 360, () => 100);
    expect(short.get("b")?.x).toBe(203);
  });
});
