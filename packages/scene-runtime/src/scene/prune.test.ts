import { describe, expect, it } from "vitest";
import { renderScene } from "../render.js";
import { riemannSpec, withPrimitives } from "../test-fixtures.js";
import { toSvgString } from "../vdom/index.js";

const svgOf = (spec: unknown): string => toSvgString(renderScene(spec).tree);

describe("static readouts", () => {
  it("drops a readout whose value no control can change", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "x0",
      value: "0",
      label: "section",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).not.toContain("section");
  });

  it("drops a readout of an expression in x alone", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "fx",
      value: "1 + 1",
      label: "two",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).not.toContain("two =");
  });

  it("keeps a readout of a primitive the control drives", () => {
    expect(svgOf(riemannSpec())).toContain("sum = ");
  });

  it("drops a readout that only repeats the param a control sets", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "count",
      value: "$n",
      label: "count",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).not.toContain("count =");
  });

  it("drops a readout of a derived value that only renames the controlled param", () => {
    const base = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "node",
      value: "$node",
      label: "node",
      corner: "bottom-left",
    }) as { model: object };
    const spec = { ...base, model: { ...base.model, derived: { node: "$n" } } };
    expect(svgOf(spec)).not.toContain("node =");
  });

  it("keeps a readout of an expression of the controlled param", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "twice",
      value: "2 * $n",
      label: "twice",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).toContain("twice = 2");
  });
});

describe("authored readouts", () => {
  it("keeps a constant readout whose unit says what it reads", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "g",
      value: "9.81",
      label: "g",
      unit: "m/s²",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).toContain("g = 9.81 m/s²");
  });

  it("keeps an echo of the controlled param that adds a unit", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "count",
      value: "$n",
      label: "count",
      unit: "/64",
      corner: "bottom-left",
    });
    expect(svgOf(spec)).toContain("count = 1/64");
  });
});
