import { describe, expect, it } from "vitest";
import type { SceneSpec } from "@aporia/core";
import { renderScene, type RenderOptions } from "../../render.js";
import { sineSpec } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";
import { buildLineFrame } from "../../frame/index.js";
import { ghostOf } from "./geometry.js";

const overlay = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  type: "prediction-overlay",
  id: "po",
  on: "ax",
  kind: "value",
  value: 0.5,
  compareTo: "fx",
  ...extra,
});

/** The overlay declared first, before the readout it compares to. */
function overlayFirst(extra: Record<string, unknown> = {}): SceneSpec {
  const spec = sineSpec();
  const [axes, ...rest] = spec.primitives;
  return { ...spec, primitives: [axes, overlay(extra), ...rest] as SceneSpec["primitives"] };
}

const paint = (spec: SceneSpec, options: RenderOptions = {}) => {
  const result = renderScene(spec, { params: { x0: 1 }, ...options });
  return { result, svg: toSvgString(result.tree) };
};

describe("prediction-overlay for a number", () => {
  it("compares with a readout declared after it and paints over it", () => {
    const { result, svg } = paint(overlayFirst());
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["po"]?.["truth"]).toBeCloseTo(Math.sin(1), 6);
    expect(result.derived["po"]?.["differs"]).toBe(1);
    expect(svg).toContain("your prediction 0.5 differs");
    expect(svg.indexOf('data-primitive="prediction-overlay"')).toBeGreaterThan(
      svg.indexOf('data-primitive="label-readout"'),
    );
  });

  it("draws a neutral grey ghost, and the verdict in tension only when it differs", () => {
    const differs = paint(overlayFirst()).svg;
    expect(differs).toContain('stroke="var(--scene-muted');
    expect(differs).toMatch(/fill="var\(--scene-tension[^"]*"[^>]*>your prediction/);
    const matches = paint(overlayFirst({ value: Math.sin(1) })).svg;
    expect(matches).toContain("matches");
    expect(matches).not.toContain("--scene-tension");
  });

  it("captions the guess as the person's own before the reveal, in the host's language", () => {
    const messages = { "prediction.yours": "tu predicción {value}" };
    const { svg } = paint(overlayFirst(), { maskDerived: true, locale: "es", messages });
    expect(svg).toContain("tu predicción 0,5");
    expect(svg).not.toContain("differs");
  });

  it("marks the x axis with a vertical line when asked", () => {
    const { svg } = paint(overlayFirst({ axis: "x", value: 3 }));
    const path = /<path d="M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)"[^>]*stroke-dasharray/.exec(svg);
    expect(path).not.toBeNull();
    expect(path?.[1]).toBe(path?.[3]);
    expect(path?.[2]).not.toBe(path?.[4]);
  });

  it("starts the caption below the readouts stacked in a top corner", () => {
    const captionY = (spec: SceneSpec): number =>
      Number(/<text[^>]*y="([\d.]+)"[^>]*>your prediction/.exec(paint(spec).svg)?.[1]);
    const free = captionY(overlayFirst({ axis: "x", value: 3 }));
    const spec = overlayFirst({ axis: "x", value: 3 });
    const corner = (id: string) => ({
      type: "label-readout",
      id,
      value: "fx.value",
      label: id,
      unit: "m",
      corner: "top-left",
    });
    const crowded = {
      ...spec,
      primitives: [...spec.primitives, corner("ra"), corner("rb")] as SceneSpec["primitives"],
    };
    expect(captionY(crowded)).toBeGreaterThanOrEqual(free + 16);
  });

  it("defaults to the x axis on a number line", () => {
    const frame = buildLineFrame({ range: [0, 10] }, 400, 120);
    const ghost = ghostOf({ value: 4 }, frame);
    expect(ghost?.axis).toBe("x");
    expect(ghost?.points[0]?.x).toBeCloseTo(frame.px(4), 6);
  });
});
