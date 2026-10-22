import { describe, expect, it } from "vitest";
import type { Props } from "../../props/read.js";
import { draw } from "../text-structure.harness.js";
import { highlight } from "./index.js";

const axes = { type: "axes", id: "ax", x: { range: [0, 10] }, y: { range: [0, 10] } };
const segment = {
  type: "segment",
  id: "s",
  on: "ax",
  from: { x: 1, y: 1 },
  to: { x: 4, y: 3 },
  tone: "ink",
};
const lens = { type: "highlight", id: "h", target: "s", interval: [2, 6], tone: "accent" };
const tf = {
  type: "text-frame",
  id: "tf",
  text: "The cat sleeps on the red rug and the dog watches",
  lang: "en",
};
const at = {
  type: "annotated-text",
  id: "at",
  on: "tf",
  spans: [
    { id: "s1", start: 0, end: 7, role: "subject" },
    { id: "s3", start: 34, end: 41, role: "subject" },
  ],
  hidden: ["s3"],
};

/** The svg of the highlight at `props[index]` on a 480 x 220 canvas. */
function paint(props: readonly Props[], index: number): string {
  return draw(highlight, props, index).svg;
}

describe("highlight", () => {
  it("matches the golden", async () => {
    await expect(paint([axes, segment, lens], 2)).toMatchFileSnapshot("__golden__/highlight.svg");
  });

  it("boxes a whole primitive with a margin around its endpoints", () => {
    const svg = paint([axes, segment, lens], 2);
    expect(svg).toContain('data-target="s"');
    expect(svg).toContain('x="83.6" y="126.2" width="136.8" height="45.2"');
  });

  it("draws the interval band across the plot", () => {
    expect(paint([axes, segment, lens], 2)).toContain(
      'x="131.2" y="16" width="166.4" height="166"',
    );
  });

  it("clamps an interval band to the plot and skips one outside it", () => {
    const clamped = { type: "highlight", id: "b", interval: [-5, 100] };
    const outside = { type: "highlight", id: "b", interval: [-10, -5] };
    expect(paint([axes, clamped], 1)).toContain('x="48" y="16" width="416" height="166"');
    expect(paint([axes, outside], 1)).not.toContain('fill-opacity="0.1"');
  });

  it("boxes one span of an annotated-text by its text line", () => {
    const svg = paint([tf, at, { type: "highlight", id: "h", target: "at.s1" }], 2);
    expect(svg).toContain('data-target="at.s1"');
    expect(svg).toContain('x="10.5" y="14" width="51.86" height="19"');
  });

  it("refuses a hidden span, a node of a primitive without spans and an unknown primitive", () => {
    expect(() => paint([tf, at, { type: "highlight", id: "h", target: "at.s3" }], 2)).toThrow(
      'names no visible span "s3"',
    );
    expect(() => paint([axes, segment, { ...lens, target: "s.x" }], 2)).toThrow(
      "has no node geometry",
    );
    expect(() => paint([axes, segment, { ...lens, target: "nope" }], 2)).toThrow(
      'must name a primitive (got "nope")',
    );
  });

  it("needs a target or an interval, and an axes frame for an interval", () => {
    expect(() => paint([axes, { type: "highlight", id: "h" }], 1)).toThrow(
      "needs a target or an interval",
    );
    expect(() => paint([{ type: "highlight", id: "h", interval: [2, 6] }], 0)).toThrow(
      "highlight needs an axes frame",
    );
  });
});
