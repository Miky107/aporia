import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { riemannSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";
import { joinLabel, readoutLine, withUnit } from "./text.js";

const svgOf = (spec: unknown): string => toSvgString(renderScene(spec).tree);

describe("readout text", () => {
  it("writes a symbol label as an equation and a word label with a colon", () => {
    expect(joinLabel("x", "2")).toBe("x = 2");
    expect(joinLabel("f(x)", "0.5")).toBe("f(x) = 0.5");
    expect(joinLabel("flexion angle", "30")).toBe("flexion angle: 30");
    expect(joinLabel("score =", "7")).toBe("score = 7");
  });

  it("puts no space before a unit that starts with a slash, percent or degree", () => {
    expect(withUnit("10", "/10")).toBe("10/10");
    expect(withUnit("45", "%")).toBe("45%");
    expect(withUnit("30", "°")).toBe("30°");
    expect(withUnit("3", "kg")).toBe("3 kg");
    expect(withUnit("3", "")).toBe("3");
  });

  it("fills a format template instead of the default join", () => {
    expect(readoutLine({ label: "n", format: "{value} of {label}" }, "4", "")).toBe("4 of n");
    expect(readoutLine({ label: "overall score" }, "8", "/10")).toBe("overall score: 8/10");
  });
});

describe("readout tone", () => {
  it("colours the value by toneWhen, falling back to its own tone", () => {
    const readout = (n: number) =>
      withPrimitives(
        {
          ...riemannSpec(),
          model: { ...riemannSpec().model, params: { n: { range: [1, 64], step: 1, init: n } } },
        },
        {
          type: "label-readout",
          id: "count",
          value: "$n",
          label: "n",
          unit: "rect",
          tone: "accent",
          toneWhen: { when: "$n > 2", then: "tension" },
        },
      );
    expect(svgOf(readout(4))).toMatch(/fill="var\(--scene-tension[^>]*>n = 4 rect</);
    expect(svgOf(readout(1))).toMatch(/fill="var\(--scene-accent[^>]*>n = 1 rect</);
  });
});

describe("readouts in a scene", () => {
  it("prints a text readout chosen by a parameter", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "size",
      value: "$n > 2 ? 'many' : 'few'",
      label: "rectangles",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).toContain("rectangles: few");
  });

  it("prints the slider's own parameter when the readout adds a unit", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "count",
      value: "$n",
      label: "n",
      unit: "rect",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).toContain("n = 1 rect");
  });

  it("draws a chipped readout as a pill", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "count",
      value: "$n",
      label: "n",
      unit: "/64",
      chip: true,
      corner: "bottom-left",
    });
    const svg = svgOf(spec);
    expect(svg).toContain("data-chip-node");
    expect(svg).toContain("1/64");
  });

  it("keeps a long readout inside the right edge", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "long",
      value: "$n",
      label: "a rather long readout label that runs wide",
      corner: "top-right",
    });
    const node = renderScene(spec).tree;
    const svg = toSvgString(node);
    const width = Number(/viewBox="0 0 ([\d.]+)/.exec(svg)?.[1] ?? Number.NaN);
    const xs = [...svg.matchAll(/<text[^>]*x="([\d.]+)"[^>]*text-anchor="end"/g)].map((m) =>
      Number(m[1]),
    );
    expect(xs.length).toBeGreaterThan(0);
    for (const x of xs) expect(x).toBeLessThanOrEqual(width);
  });
});

describe("model chips", () => {
  it("draws a derived value marked as a chip in the figure", () => {
    const base = riemannSpec();
    const spec = {
      ...base,
      model: {
        ...base.model,
        derived: { half: { expr: "$n / 2", label: "half", unit: "%", chip: true } },
      },
    };
    const svg = svgOf(spec);
    expect(svg).toContain('data-primitive="model-chips"');
    expect(svg).toMatch(/>0\.50?%</);
  });

  it("draws nothing when no derived value is a chip", () => {
    expect(svgOf(riemannSpec())).not.toContain("model-chips");
  });
});
