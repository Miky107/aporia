import { expect, it } from "vitest";
import {
  compileStage,
  resolveStage,
  copyGroup,
  renderStage,
  fit2d,
  stageViewports,
  riemann,
  tangent,
  secant,
  parametric,
  streamline,
  trajectoryPoints,
  surface,
} from "../index.js";
import { svgMatrix } from "./svg-matrix.js";
import { pathBounds } from "./path-bounds.js";
import { parsePath, correspond } from "./paths.js";
import { toSvgString } from "@aporia/scene-runtime/vdom";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 640,
  height: 400,
  locale: "en",
  params: {},
  theme: {
    ink: "#111111",
    accent: "#3377aa",
    muted: "#888888",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
it("maps coordinates through axes, including transformed groups", () => {
  const s = compileStage({
    nodes: [
      {
        id: "axis",
        kind: "axes",
        x: 40,
        y: 20,
        width: 200,
        height: 100,
        domain: [-1, 1],
        range: [-1, 1],
      },
      { id: "point", kind: "circle", coordinates: "axis", x: 1, y: 1, radius: 0.02 },
      {
        id: "curve",
        kind: "plot",
        coordinates: "axis",
        expr: "x",
        domain: [-1, 1],
        range: [-1, 1],
      },
    ],
  });
  const ns = resolveStage(s, context);
  expect(ns[1]?.bounds.x).toBeCloseTo(238);
  expect(ns[1]?.bounds.y).toBeCloseTo(19);
  expect(ns[2]?.bounds).toEqual({ x: 40, y: 20, width: 200, height: 100 });
  expect(toSvgString(renderStage(s, context))).toContain("data-stage-body");
});
it("subdivides nonlinear deformations and reuses geometry on opacity changes", () => {
  const s = compileStage({
    nodes: [
      {
        id: "curve",
        kind: "polygon",
        points: [
          [0, 0],
          [2, 0],
          [2, 2],
        ],
        deformation: ["x", "y+x^2"],
        resolution: 30,
      },
    ],
  });
  const a = resolveStage(s, context)[0];
  expect(a?.points.length).toBe(30);
  expect(a?.bounds.height).toBe(6);
  const b = resolveStage(s, { ...context, pose: { curve: { opacity: 0.5 } } })[0];
  expect(a?.paths).toBe(b?.paths);
});
it("clones authored values and explicitly remaps a group subtree", () => {
  const s = compileStage({
    nodes: [
      { id: "a", kind: "circle", radius: 5, role: "accent" },
      { id: "b", copyOf: "a", x: 30 },
    ],
  });
  expect(s.byId.get("b")?.radius).toBe(5);
  expect(s.byId.get("b")?.kind).toBe("circle");
  expect(() =>
    compileStage({
      nodes: [
        { id: "a", copyOf: "b" },
        { id: "b", copyOf: "a" },
      ],
    }),
  ).toThrow("cyclic");
  expect(() => compileStage({ nodes: [{ id: "b", copyOf: "missing" }] })).toThrow("unknown");
  const copy = copyGroup(
    [
      { id: "g", kind: "group" },
      { id: "a", kind: "rect", parent: "g" },
      { id: "b", kind: "line", parent: "g", from: { target: "a" }, to: { target: "external" } },
    ],
    "g",
    "copy_",
  );
  expect(copy[2]?.["from"]).toEqual({ target: "copy_a" });
  expect(copy[2]?.["to"]).toEqual({ target: "external" });
  expect(() => copyGroup([], "missing", "copy_")).toThrow("unknown");
});
it("reconstructs numeric/vector dependencies and rejects cycles and multiple writers", () => {
  const nodes = [
    { id: "vector", kind: "tracker", value: [2, 3] },
    { id: "value", kind: "number" },
  ];
  const binding = {
    target: "value",
    property: "value",
    expr: "a*2",
    sources: { a: { node: "vector", property: "value", index: 1 } },
  };
  const s = compileStage({ nodes, bindings: [binding] });
  expect(resolveStage(s, context)[1]?.props["value"]).toBe(6);
  expect(
    resolveStage(s, { ...context, pose: { vector: { value: [2, 7] } } })[1]?.props["value"],
  ).toBe(14);
  expect(() => compileStage({ nodes, bindings: [binding, binding] })).toThrow("multiple");
  expect(() =>
    compileStage({
      nodes,
      bindings: [
        { ...binding, target: "vector", sources: { a: { node: "vector", property: "value" } } },
      ],
    }),
  ).toThrow("cyclic");
  expect(() => compileStage({ nodes, bindings: [{ ...binding, target: "missing" }] })).toThrow(
    "unknown",
  );
  expect(() =>
    resolveStage(
      compileStage({
        nodes,
        bindings: [{ ...binding, sources: { a: { node: "vector", property: "role" } } }],
      }),
      context,
    ),
  ).toThrow("invalid");
});
it("stacks linked viewports and preserves camera identity across sizes", () => {
  const s = compileStage({
    viewports: [
      { id: "a", box: [0, 0, 320, 250] },
      { id: "b", box: [320, 0, 320, 250] },
    ],
    nodes: [{ id: "p", kind: "circle", viewport: "b" }],
  });
  const narrow = stageViewports(s, {
    ...context,
    width: 390,
    cameras: { b: { center: [20, 30], scale: 2 } },
  });
  expect(narrow[1]?.box).toEqual({ x: 0, y: 266, width: 390, height: 250 });
  expect(narrow[1]?.matrix).toEqual([2, 0, 0, 2, 155, 331]);
  expect(stageViewports(s, context)[1]?.box.x).toBe(320);
  const fit = fit2d(
    { x: 100, y: 200, width: 100, height: 50 },
    { x: 0, y: 0, width: 400, height: 200 },
    0,
  );
  expect(fit).toEqual({ center: [150, 225], scale: 4 });
  expect(() =>
    fit2d({ x: 0, y: 0, width: 1, height: 1 }, { x: 0, y: 0, width: 390, height: 250 }, -1),
  ).toThrow();
});
it("wraps rows at measured widths while keeping readable text", () => {
  const s = compileStage({
    nodes: [
      { id: "g", kind: "group", layout: { mode: "row", gap: 10 } },
      ...Array.from({ length: 3 }, (_, i) => ({
        id: `item${String(i)}`,
        kind: "rect",
        width: 150,
        height: 30,
        parent: "g",
      })),
    ],
  });
  const n = resolveStage(s, { ...context, width: 390 });
  expect(n[3]?.bounds.y).toBe(40);
  expect(n[3]?.bounds.x).toBe(0);
});
it("retains contour corners and holes during morph preparation", () => {
  const a = parsePath("M0 0L2 0L2 1L0 1Z M.2 .2L.2 .8L1 .8Z"),
    b = parsePath("M0 0L4 0L4 1L0 1Z M.2 .2L1 .8L.2 .8Z");
  const c = correspond(a, b, 8);
  expect(c.from[0]).toContainEqual([2, 0]);
  expect(c.from[1]?.length).toBe(c.to[1]?.length);
  expect(() => correspond(a, b, 5000)).toThrow("budget");
  expect(() =>
    correspond([{ points: [], closed: false }], [{ points: [], closed: false }]),
  ).toThrow();
});
it("measures SVG extrema and composes exact affine syntax", () => {
  expect(pathBounds("M0 0Q1 2 2 0").height).toBe(1);
  expect(pathBounds("M0 0C1 2 2 2 3 0").height).toBe(1.5);
  expect(pathBounds("M0 0h10v20z")).toEqual({ x: 0, y: 0, width: 10, height: 20 });
  expect(svgMatrix("translate(5 6) scale(2) rotate(90)")[4]).toBe(5);
  expect(svgMatrix("matrix(1 0 0 1 4 5)")).toEqual([1, 0, 0, 1, 4, 5]);
  expect(svgMatrix("skewX(45) skewY(0)")[2]).toBeCloseTo(1);
  expect(() => svgMatrix("garbage")).toThrow();
  expect(() => svgMatrix("bogus(2)")).toThrow();
  expect(() => svgMatrix("scale(NaN)")).toThrow();
});
it("samples curves, calculus and deterministic flow without playback history", () => {
  expect(riemann((x) => x * x, [0, 1], 100).sum).toBeCloseTo(1 / 3, 4);
  expect(riemann((x) => -x, [0, 1], 2, "right").rectangles[1]?.y).toBe(-1);
  expect(secant((x) => x * x, 2, 1)).toEqual([
    { x: 2, y: 4 },
    { x: 3, y: 9 },
  ]);
  const t = tangent((x) => x * x, 2, 2);
  expect(t[1].y - t[0].y).toBeCloseTo(8);
  const input = { map: ["-y", "x"] as const, start: [1, 0] as const, duration: 2, dt: 0.01 };
  const trajectory = streamline(input);
  expect(streamline(input)).toBe(trajectory);
  const points = trajectoryPoints(trajectory, Math.PI / 2, 100);
  expect(points.at(-1)?.x).toBeCloseTo(0, 4);
  expect(points.at(-1)?.y).toBeCloseTo(1, 4);
  const mesh = surface((u, v) => [u, v, u * v], 4);
  expect(mesh.vertices).toHaveLength(25);
  expect(mesh.faces).toHaveLength(32);
  expect(() => surface(() => [Infinity, 0, 0])).toThrow();
  expect(() => surface(() => [0, 0, 0], 200)).toThrow();
  expect(() => secant((x) => x, 0, 0)).toThrow();
  expect(() => parametric((t) => ({ x: t, y: 0 }), [0, 1], 1)).toThrow();
  expect(() => riemann((x) => x, [0, 1], 0)).toThrow();
  expect(() => streamline({ ...input, dt: 0 })).toThrow();
});
it("renders clipped images, sampled fields, opacity and user-language numbers", () => {
  const s = compileStage({
    nodes: [
      { id: "clip", kind: "circle", radius: 30, definition: true },
      { id: "masked", kind: "ellipse", height: 30, clip: "clip", mask: "clip" },
      { id: "image", kind: "image", asset: "test", x: 100 },
      { id: "field", kind: "vectorField", rows: 3, columns: 3, map: ["-y", "x"] },
      { id: "readout", kind: "number", value: 1234.5 },
      { id: "line", kind: "arrow", width: 20, height: 10 },
    ],
  });
  const svg = toSvgString(
    renderStage(s, {
      ...context,
      namespace: "one",
      assets: { test: "data:image/png;base64,aGVsbG8=" },
    }),
  );
  expect(svg).toContain("clipPath");
  expect(svg).toContain("<image");
  expect(svg).toContain("1,234.5");
  expect(svg).toContain("marker-end");
  expect(() => renderStage(s, context)).toThrow("resource");
});
it("rejects duplicate view identities and invalid visual values", () => {
  expect(() =>
    compileStage({
      viewports: [
        { id: "v", box: [0, 0, 20, 20] },
        { id: "v", box: [20, 0, 20, 20] },
      ],
      nodes: [{ id: "p", kind: "circle" }],
    }),
  ).toThrow("duplicate");
  const s = compileStage({ nodes: [{ id: "p", kind: "circle" }] });
  expect(() => resolveStage(s, { ...context, pose: { p: { x: Infinity } } })).toThrow("finite");
  expect(() => resolveStage(s, { ...context, pose: { p: { random: 1 } } })).toThrow("unknown");
});
it("keeps braces, outlines and underlines bound to transformed geometry", () => {
  const s = compileStage({
    nodes: [
      { id: "p", kind: "rect", x: 100, y: 100, width: 40, height: 20 },
      { id: "b", kind: "brace", source: "p" },
      { id: "o", kind: "outline", source: "p" },
      { id: "u", kind: "underline", source: "p" },
    ],
  });
  const n = resolveStage(s, context);
  expect(n[2]?.bounds).toEqual({ x: 95, y: 95, width: 50, height: 30 });
  expect(n[3]?.points).toEqual([
    { x: 95, y: 125 },
    { x: 145, y: 125 },
  ]);
  expect(n[1]?.points).toHaveLength(7);
});
it("rejects a drag mapping whose visual quantity cannot track the declared parameter directly", () => {
  expect(() =>
    compileStage({
      nodes: [{ id: "p", kind: "circle", x: "2*px", label: "Position", drag: { x: "px" } }],
    }),
  ).toThrow("directly");
});
