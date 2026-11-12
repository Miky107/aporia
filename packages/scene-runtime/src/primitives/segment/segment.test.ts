import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";

const segment = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: "segment",
  id: "s",
  on: "ax",
  from: { x: 1, y: 0 },
  to: { x: 3, y: 1 },
  ...extra,
});

const svgOf = (extra: Record<string, unknown> = {}, locale = "en"): string =>
  toSvgString(
    renderScene(withPrimitives(sineSpec(), segment(extra)), { params: { x0: 1 }, locale }).tree,
  );

const segmentGroup = (svg: string): string =>
  /<g data-primitive="segment"[^]*?(?=<g data-primitive|<\/svg>)/.exec(svg)?.[0] ?? "";

describe("segment style and label", () => {
  it("keeps the plain solid stroke when nothing is asked", () => {
    const group = segmentGroup(svgOf());
    expect(group).toContain('stroke-width="1.5"');
    expect(group).not.toContain("stroke-dasharray");
    expect(group).not.toContain("stroke-opacity");
    expect(group).not.toContain("<text");
  });

  it("draws dashed, wider and translucent strokes", () => {
    const group = segmentGroup(svgOf({ dashed: true, width: 3, opacity: 0.4, tone: "muted" }));
    expect(group).toContain('stroke-dasharray="5 4"');
    expect(group).toContain('stroke-width="3"');
    expect(group).toContain('stroke-opacity="0.4"');
    expect(group).toContain("--scene-muted");
  });

  it("labels the middle, outside the clip, with {length} and {slope} in the axes' number format", () => {
    const group = segmentGroup(svgOf({ label: "m = {slope}" }, "es"));
    expect(group).toContain(">m = 0,5</text>");
    expect(group).toMatch(/<g clip-path="url\(#aporia-plot\)"><line/);
    expect(group).not.toMatch(/<g data-primitive="segment"[^>]*clip-path/);
  });

  it("keeps a short segment's label beside its middle, not at the tip", () => {
    const group = segmentGroup(
      svgOf({ from: { x: 1, y: 0 }, to: { x: 1.05, y: 0.025 }, label: "m" }),
    );
    const line = /<line[^>]*x1="([\d.]+)"[^>]*x2="([\d.]+)"/.exec(group);
    const text = /<text[^>]*x="([\d.]+)"/.exec(group);
    const mid = (Number(line?.[1]) + Number(line?.[2])) / 2;
    expect(Math.abs(Number(text?.[1]) - mid)).toBeLessThanOrEqual(10);
  });
});
