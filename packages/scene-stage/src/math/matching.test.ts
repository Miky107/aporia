import { expect, it } from "vitest";
import { matchFormula, matchParts } from "./matching.js";
import { typesetMath } from "./index.js";
import { compileMotion, sampleMotion } from "@aporia/scene-runtime/motion";
import { mathParts } from "../render/math-parts.js";
import { toSvgString } from "@aporia/scene-runtime/vdom";
import {
  fadeIn,
  fadeOut,
  grow,
  indicate,
  draw,
  erase,
  writeParts,
  followPath,
  morphPath,
  applyMatrix,
} from "../effects.js";
import { parsePath } from "../geometry/paths.js";
it("uses explicit identities and never guesses between repeated terms", () => {
  expect(matchParts({ parts: { a: "x", b: "x" } }, { parts: { a: "x", b: "x" } })).toEqual([
    { from: "a", to: "a" },
    { from: "b", to: "b" },
  ]);
  expect(() =>
    matchParts({ parts: { a: "x" } }, { parts: { b: "x", c: "x" } }, { byText: true }),
  ).toThrow("ambiguous");
  expect(matchParts({ parts: { a: "x" } }, { parts: { b: "x" } }, { byText: true })).toEqual([
    { from: "a", to: "b" },
  ]);
  expect(matchParts({ parts: { a: "x" } }, { parts: { b: "y" } })).toEqual([]);
  expect(() =>
    matchParts({ parts: { a: "x" } }, { parts: { b: "x" } }, { map: { a: "missing" } }),
  ).toThrow("unknown");
  expect(() =>
    matchParts({ parts: { a: "x" } }, { parts: { b: "x" } }, { map: { z: "b" } }),
  ).toThrow("unknown");
  expect(() =>
    matchParts({ parts: { a: "x", c: "y" } }, { parts: { b: "x" } }, { map: { a: "b", c: "b" } }),
  ).toThrow("ambiguous");
});
it("moves and scales corresponding formula parts in whole typeset expressions", () => {
  const a = typesetMath("{{a}}+{{b}}", { a: "x", b: "y" }),
    b = typesetMath("{{b}}+{{a}}", { a: "x", b: "y" });
  const source = { id: "source", graphic: a, matrix: [1, 0, 0, 1, 0, 0] as const, fontSize: 20 };
  const target = { id: "target", graphic: b, matrix: [1, 0, 0, 1, 200, 0] as const, fontSize: 30 };
  const plan = matchFormula(
    source,
    target,
    [
      { from: "a", to: "a" },
      { from: "b", to: "b" },
    ],
    1000,
  );
  const compiled = compileMotion(plan, { source: { opacity: 1 }, target: { opacity: 0 } }),
    frame = sampleMotion(compiled, 800);
  expect(frame["source.a"]?.["affine"]).toEqual([1.5, 0, 0, 1.5, 0, 0]);
  expect(frame["source.a"]?.["x"]).toBeGreaterThan(200);
  const shifted = mathParts(a.tree, "source", frame, { graphic: a, size: 20 });
  expect(shifted).not.toBe(a.tree);
  expect(mathParts(a.tree, "source")).toBe(a.tree);
  expect(toSvgString(shifted)).toContain("matrix(");
  expect(() =>
    matchFormula({ ...source, matrix: [0, 0, 0, 0, 0, 0] }, target, [{ from: "a", to: "a" }]),
  ).toThrow("invertible");
  expect(() => matchFormula(source, target, [{ from: "missing", to: "a" }])).toThrow("unmeasured");
});
it("provides bounded visual effects and explicit contour transformations", () => {
  const baseline = {
    p: { opacity: 1, growth: 1, emphasis: 0, draw: 1, fillProgress: 1, x: 0, y: 0 },
  };
  for (const effect of [
    fadeIn("p"),
    fadeOut("p"),
    grow("p"),
    indicate("p"),
    draw("p"),
    erase("p"),
    writeParts("p", []),
    followPath("p", [
      [0, 0],
      [10, 10],
      [20, 0],
    ]),
  ]) {
    const c = compileMotion(effect, baseline);
    expect(c.duration).toBeGreaterThan(0);
    expect(sampleMotion(c, c.duration)).toHaveProperty("p");
  }
  const parts = compileMotion(writeParts("f", ["a", "b"]));
  expect(sampleMotion(parts, parts.duration)["f.b"]?.["opacity"]).toBe(1);
  const paths = compileMotion(
    morphPath("p", parsePath("M0 0L10 0L10 10Z"), parsePath("M0 0L20 0L20 20Z")),
  );
  expect(sampleMotion(paths, paths.duration)["p"]?.["paths"]).toBeDefined();
  expect(compileMotion(applyMatrix("p", [1, 0, 0, 0])).duration).toBe(1000);
  expect(compileMotion(applyMatrix("p", [1, 0, 0, 1, 20, 30])).duration).toBe(1000);
  expect(() => applyMatrix("p", [1, 2])).toThrow("coordinates");
});
it("preserves reflection and shear in explicit term correspondences", () => {
  const graphic = typesetMath("{{x}}", { x: "x" });
  const from = { id: "a", graphic, fontSize: 20, matrix: [1, 0, 0, 1, 0, 0] as const };
  const to = { ...from, id: "b", matrix: [-1, 0, 0.5, 1, 50, 0] as const };
  const motion = compileMotion(matchFormula(from, to, [{ from: "x", to: "x" }], 1000), {
    a: { opacity: 1 },
    b: { opacity: 0 },
  });
  expect(sampleMotion(motion, 800)["a.x"]?.["affine"]).toEqual([-1, 0, 0.5, 1, 0, 0]);
});
it("addresses matrix rows and columns by explicit cell identities", async () => {
  const { matrixCell, matrixRow, matrixColumn, cellBounds } = await import("./matrix.js");
  const { prepareStage } = await import("../prepare.js"),
    { compileStage } = await import("../compile.js");
  const prepared = await prepareStage(
    compileStage({
      nodes: [
        {
          id: "m",
          kind: "matrix",
          values: [
            [1, 2],
            [3, 4],
          ],
        },
      ],
    }),
  );
  expect(matrixCell("m", 1, 0)).toBe("m.cell_1_0");
  expect(matrixRow("m", 0, 2)).toEqual(["m.cell_0_0", "m.cell_0_1"]);
  expect(matrixColumn("m", 1, 2)).toEqual(["m.cell_0_1", "m.cell_1_1"]);
  const math = prepared.math["m"];
  if (!math) throw new Error("unprepared matrix");
  expect(cellBounds(math, 1, 1).width).toBeGreaterThan(0);
  expect(() => matrixCell("m", -1, 0)).toThrow();
  expect(() => matrixRow("m", 0, 50)).toThrow();
  expect(() => cellBounds(math, 5, 5)).toThrow();
});
it("retains curved term paths and does not clip moved glyphs to their original SVG", async () => {
  const { compileStage, renderStage } = await import("../index.js"),
    { prepareStage } = await import("../prepare.js");
  const graphic = typesetMath("{{x}}", { x: "x" }),
    source = { id: "a", graphic, fontSize: 20, matrix: [1, 0, 0, 1, 0, 0] as const };
  const plan = matchFormula(
    source,
    { ...source, id: "b", matrix: [1, 0, 0, 1, 100, 100] },
    [{ from: "x", to: "x", bend: [0, -30] }],
    1000,
  );
  const c = compileMotion(plan, { a: { opacity: 1 }, b: { opacity: 0 } }),
    frame = sampleMotion(c, 400);
  expect(frame["a.x"]?.["y"]).toBeCloseTo(20);
  const s = compileStage({ nodes: [{ id: "a", kind: "math", tex: "{{x}}", parts: { x: "x" } }] });
  const tree = renderStage(s, {
    width: 390,
    height: 300,
    locale: "en",
    params: {},
    prepared: await prepareStage(s),
    pose: frame,
    theme: {
      ink: "#111111",
      accent: "#3377aa",
      muted: "#888888",
      tension: "#cc7755",
      background: "#ffffff",
    },
  });
  expect(toSvgString(tree)).toContain('overflow="visible"');
});
