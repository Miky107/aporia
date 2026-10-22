// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { loadScene2d, paintScene2d, primitiveTypes, renderOptions } from "./scene2d.js";
import { toDom } from "./svg-dom.js";

const SPEC = {
  version: "1",
  model: {
    kind: "function",
    expr: "sin(x)",
    domain: [0, 6.28],
    params: { x0: { range: [0, 6.28], step: 0.1, init: 0 } },
    checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
  },
  primitives: [
    {
      type: "axes",
      id: "ax",
      x: { range: [0, 6.28], label: "x" },
      y: { range: [-1.2, 1.2], label: "y" },
    },
    { type: "curve", id: "f", of: "model", on: "ax" },
    { type: "label-readout", id: "fx", value: "f($x0)", label: "f(x0)", corner: "top-right" },
  ],
  interaction: [{ id: "control", kind: "slider", sets: "x0", label: "x0" }],
  bindings: [{ param: "x0", to: ["fx.value"] }],
};

const OPTIONS = {
  localization: { locale: "en" },
  width: 400,
  height: 260,
  reducedMotion: true,
} as const;

describe("2D adapter", () => {
  it("lists each primitive type once", () => {
    expect(primitiveTypes(SPEC)).toEqual(["axes", "curve", "label-readout"]);
    expect(primitiveTypes({})).toEqual([]);
  });

  it("hands the locale and translations to the runtime", () => {
    const o = renderOptions({
      ...OPTIONS,
      localization: { locale: "pt-BR", messages: { a: "b" } },
      revealed: ["prediction"],
    });
    expect(o).toMatchObject({
      locale: "pt-BR",
      messages: { a: "b" },
      width: 400,
      height: 260,
      revealed: ["prediction"],
      maskDerived: true,
    });
    expect(renderOptions(OPTIONS)).not.toHaveProperty("messages");
  });

  it("paints once and keeps the DOM equal to the runtime's tree across updates and resizes", async () => {
    await loadScene2d(SPEC);
    const host = document.createElement("div");
    const scene = paintScene2d(host, SPEC, OPTIONS);
    expect(host.firstChild).toBe(scene.root);
    expect((scene.root as Element).tagName).toBe("svg");
    scene.setParams({ x0: 1.5 });
    expect(scene.root.isEqualNode(toDom(scene.instance.tree, document))).toBe(true);
    expect(scene.instance.derived["fx"]?.["value"]).toBeCloseTo(Math.sin(1.5), 3);
    scene.resize(320, 300);
    expect(scene.instance.params["x0"]).toBe(1.5);
    expect(host.firstChild).toBe(scene.root);
    expect((scene.root as Element).getAttribute("viewBox")).toContain("320");
    scene.dispose();
  });
});
