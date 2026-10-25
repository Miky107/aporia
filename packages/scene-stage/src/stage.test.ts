import { expect, it } from "vitest";
import { compileStage, resolveStage, renderStage } from "./index.js";
import { prepareStage } from "./prepare.js";
import { toSvgString as serialize } from "@aporia/scene-runtime/vdom";
import type { StageContext } from "./types.js";
import { multiply, inverse, poseMatrix, transform } from "./geometry/affine.js";
import { coordsToPoint, pointToCoords } from "./geometry/coordinates.js";
import { parsePath, correspond } from "./geometry/paths.js";

const context: StageContext = {
  width: 640,
  height: 400,
  locale: "es",
  params: {},
  theme: {
    ink: "#eeeeee",
    accent: "#66bbcc",
    muted: "#888888",
    tension: "#dd7755",
    background: "#111111",
  },
};
it("keeps nested group placement, measured bounds and anchors consistent", () => {
  const stage = compileStage({
    nodes: [
      { id: "group", kind: "group", x: 10, y: 20, layout: { mode: "row", gap: 10 } },
      { id: "a", kind: "rect", parent: "group", width: 40, height: 20 },
      { id: "b", kind: "rect", parent: "group", width: 30, height: 20 },
      { id: "other", kind: "rect", x: 200, y: 100, width: 20, height: 20 },
      {
        id: "line",
        kind: "arrow",
        from: { target: "b", at: "right" },
        to: { target: "other", at: "left" },
      },
    ],
  });
  const nodes = resolveStage(stage, context),
    group = nodes.find((n) => n.source.id === "group"),
    b = nodes.find((n) => n.source.id === "b");
  expect(group?.bounds).toEqual({ x: 10, y: 20, width: 80, height: 20 });
  expect(b?.bounds.x).toBe(60);
  expect(nodes.find((n) => n.source.id === "line")?.points).toEqual([
    { x: 90, y: 30 },
    { x: 200, y: 110 },
  ]);
});
it("places a complete group relative to another object and updates the connection", () => {
  const s = compileStage({
    nodes: [
      { id: "reference", kind: "rect", x: 100, y: 80, width: 40, height: 20 },
      { id: "group", kind: "group", place: { target: "reference", side: "right", gap: 12 } },
      { id: "child", kind: "circle", parent: "group", radius: 10 },
      {
        id: "link",
        kind: "line",
        from: { target: "reference", at: "right" },
        to: { target: "child", at: "left" },
      },
    ],
  });
  const nodes = resolveStage(s, context),
    child = nodes.find((n) => n.source.id === "child");
  expect(child?.bounds.x).toBeCloseTo(152);
  expect(nodes.find((n) => n.source.id === "link")?.points.at(-1)?.x).toBeCloseTo(152);
});
it("inherits visibility without turning every mark into a control", () => {
  const s = compileStage({
    nodes: [
      { id: "g", kind: "group", opacity: 0 },
      { id: "a", kind: "rect", parent: "g" },
    ],
  });
  const xml = serialize(renderStage(s, context));
  expect(xml).not.toContain('role="button"');
  expect(xml).toContain('display="none"');
  const pick = compileStage({
    nodes: [{ id: "a", kind: "rect", label: "Objeto", selectable: true }],
  });
  expect(serialize(renderStage(pick, { ...context, selection: ["a"] }))).toContain(
    'aria-pressed="true"',
  );
});
it("uses safe compiled expressions and preserves geometry for opacity-only updates", () => {
  const s = compileStage({ nodes: [{ id: "a", kind: "circle", radius: "$r" }] });
  const a = resolveStage(s, { ...context, params: { r: 20 } })[0];
  const b = resolveStage(s, { ...context, params: { r: 20 }, pose: { a: { opacity: 0.4 } } })[0];
  expect(a?.paths).toBe(b?.paths);
  expect(a?.bounds.width).toBeCloseTo(40);
  expect(() => resolveStage(s, { ...context, params: { r: Infinity } })).toThrow();
});
it("rejects ambiguous structures and unsupported coordinates before rendering", () => {
  expect(() =>
    compileStage({
      nodes: [
        { id: "a", kind: "rect" },
        { id: "a", kind: "circle" },
      ],
    }),
  ).toThrow("duplicate");
  expect(() => compileStage({ nodes: [{ id: "a", kind: "rect", parent: "missing" }] })).toThrow(
    "unknown",
  );
  expect(() =>
    compileStage({
      nodes: [
        { id: "a", kind: "group", parent: "b" },
        { id: "b", kind: "group", parent: "a" },
      ],
    }),
  ).toThrow("cyclic");
  expect(() => compileStage({ nodes: [{ id: "a", kind: "rect", selectable: true }] })).toThrow(
    "localized label",
  );
  expect(() => compileStage({ nodes: [{ id: "a", kind: "rect", viewport: "bad" }] })).toThrow(
    "viewport",
  );
  expect(() => compileStage({ nodes: [{ id: "a", kind: "axes", domain: [1, 0] }] })).toThrow(
    "increase",
  );
  expect(() =>
    compileStage({ nodes: [{ id: "a", kind: "matrix", values: [[1], [2, 3]] }] }),
  ).toThrow("rows");
});
it("prepares whole equations and independently addressable matrix cells", async () => {
  const s = compileStage({
    nodes: [
      { id: "eq", kind: "math", tex: "\\frac{ {{a}} }{ {{b}} }", parts: { a: "x", b: "y" } },
      {
        id: "matrix",
        kind: "matrix",
        values: [
          [1, 2],
          [3, 4],
        ],
        x: 180,
      },
    ],
  });
  const prepared = await prepareStage(s);
  expect(prepared.math.matrix?.parts).toHaveLength(4);
  expect(serialize(renderStage(s, { ...context, prepared }))).toContain("data-math-part");
});
it("round-trips coordinates and affine transforms including reflections", () => {
  const m = poseMatrix({ x: 30, y: 20, rotate: 37, scaleX: -2, scaleY: 3 }),
    inv = inverse(m);
  expect(inv).toBeDefined();
  if (!inv) throw new Error("expected an invertible test matrix");
  const q = transform(multiply(inv, m), { x: 5, y: 7 });
  expect(q.x).toBeCloseTo(5);
  expect(q.y).toBeCloseTo(7);
  expect(inverse([0, 0, 0, 1, 0, 0])).toBeUndefined();
  const c = { domain: [-2, 3] as const, range: [-1, 5] as const, width: 300, height: 180 };
  const p = pointToCoords(c, coordsToPoint(c, 1.2, 3.4));
  expect(p.x).toBeCloseTo(1.2);
  expect(p.y).toBeCloseTo(3.4);
});
it("normalizes SVG subpaths and refuses morphs that erase holes", () => {
  const a = parsePath("M0 0H10V10H0Z M2 2Q5 8 8 2Z");
  const b = parsePath("M0 0L20 0L20 20L0 20Z M4 4C5 8 8 8 16 4Z");
  expect(a).toHaveLength(2);
  expect(a[0]?.closed).toBe(true);
  expect(correspond(a, b, 20).from[0]?.length).toBeGreaterThanOrEqual(20);
  expect(() => correspond(a, b.slice(0, 1))).toThrow("topology");
  expect(parsePath("M0 0A10 10 0 0 1 20 0")[0]?.points.length).toBeGreaterThan(2);
  expect(() => parsePath("bad")).toThrow();
});
it("refuses an unbounded content canvas before allocating browser resources", () => {
  const stage = compileStage({ nodes: [{ id: "point", kind: "circle", y: 5000 }] });
  expect(() => renderStage(stage, context)).toThrow("content height budget");
});
