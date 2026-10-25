import { expect, it } from "vitest";
import type { VNode } from "@aporia/scene-runtime/vdom";
import { compileMotion, sampleMotion } from "@aporia/scene-runtime/motion";
import { typesetMath } from "../math/index.js";
import { mathParts } from "./math-parts.js";
import { draw } from "../effects.js";
import { importSvg } from "../assets/svg.js";
import { compileStage, renderStage, type StageContext } from "../index.js";
import { parsePath, pathLength } from "../geometry/paths.js";
function nodes(tree: VNode): VNode[] {
  return [tree, ...tree.children.filter((c): c is VNode => typeof c === "object").flatMap(nodes)];
}
const context: StageContext = {
  width: 400,
  height: 300,
  params: {},
  locale: "en",
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#3388bb",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
it("constructs formula contours then fills, including arbitrary seeks and a direct final reconstruction", () => {
  const graphic = typesetMath("{{a}}+{{b}}", { a: "2", b: "3" }),
    timeline = compileMotion(draw("f.a", 1000), { "f.a": { draw: 1, fillProgress: 1 } });
  const at = (time: number) =>
    nodes(mathParts(graphic.tree, "f", sampleMotion(timeline, time), { graphic, size: 30 }));
  const glyph = (time: number) => at(time).find((n) => n.tag === "path");
  expect(at(0).some((node) => node.attrs["display"] === "none")).toBe(true);
  const length = (time: number) => pathLength(parsePath(String(glyph(time)?.attrs["d"])));
  expect(length(300) / length(1000)).toBeCloseTo(
    Number(sampleMotion(timeline, 300)["f.a"]?.["draw"]),
    5,
  );
  expect(glyph(300)?.attrs["fill-opacity"]).toBe(0);
  expect(glyph(800)?.attrs["fill-opacity"]).toBeGreaterThan(0);
  expect(glyph(800)?.attrs["fill-opacity"]).toBeLessThan(1);
  expect(glyph(800)?.attrs["stroke"]).not.toBe("none");
  expect(glyph(1000)?.attrs["pathLength"]).toBeUndefined();
  expect(at(0).some((node) => node.attrs["display"] === "none")).toBe(true);
  expect(
    nodes(
      mathParts(graphic.tree, "f", { "f.a": { draw: 1, fillProgress: 1 } }, { graphic, size: 30 }),
    ),
  ).toEqual(at(1000));
});
it("applies semantic part color without filling an authored outline or coloring its neighbors", () => {
  const graphic = importSvg(
    '<svg viewBox="0 0 100 100"><g id="part" fill="none" stroke="#123456"><circle r="10"/></g><rect width="5" height="5" fill="#abcdef"/></svg>',
  );
  const result = nodes(
    mathParts(
      graphic.tree,
      "art",
      { "art.part": { role: "accent" } },
      { graphic, size: 1, ink: () => "#ff0000" },
    ),
  );
  expect(result.find((n) => n.tag === "circle")?.attrs["stroke"]).toBe("#ff0000");
  expect(result.find((n) => n.tag === "circle")?.attrs["fill"]).toBeUndefined();
  expect(result.find((n) => n.tag === "rect")?.attrs["fill"]).toBe("#abcdef");
});
it("draws standalone arrows and keeps undrawn interactive groups out of focus and emphasis", () => {
  const stage = compileStage({
    nodes: [
      { id: "g", kind: "group", draw: 0 },
      {
        id: "a",
        parent: "g",
        kind: "arrow",
        label: "Direction",
        selectable: true,
        width: 100,
        height: 0,
      },
    ],
  });
  const hidden = nodes(renderStage(stage, { ...context, selection: ["a"] }));
  const arrow = hidden.find((n) => n.attrs["data-stage-node"] === "a");
  expect(arrow?.attrs["display"]).toBe("none");
  expect(arrow?.attrs["tabindex"]).toBeUndefined();
  expect(hidden.some((n) => n.tag === "rect" && n.attrs["stroke"] === context.theme.accent)).toBe(
    false,
  );
  const visible = nodes(renderStage(stage, { ...context, pose: { g: { draw: 0.5 } } }));
  expect(
    visible.some((n) => n.tag === "path" && String(n.attrs["marker-end"]).startsWith("url(#")),
  ).toBe(false);
  const shaft = visible.find((n) => n.tag === "path" && n.attrs["d"] === "M0,0 L50,0");
  expect(shaft?.attrs["stroke-dasharray"]).toBeUndefined();
  expect(shaft?.attrs["vector-effect"]).toBe("non-scaling-stroke");
});
it("leaves clip definitions intact and refuses contour effects on non-geometric source content", () => {
  const graphic = importSvg(
    '<svg viewBox="0 0 100 100"><defs><clipPath id="clip"><rect width="50" height="100"/></clipPath></defs><path d="M0 0L100 100" clip-path="url(#clip)"/></svg>',
  );
  const result = nodes(
    mathParts(graphic.tree, "art", {}, { graphic, size: 1, drawing: { draw: 0.5 } }),
  );
  expect(result.find((n) => n.tag === "rect")?.attrs["pathLength"]).toBeUndefined();
  expect(result.find((n) => n.tag === "path")?.attrs["d"]).toBe("M0,0 L50,50");
  for (const source of [
    "<text>Label</text>",
    '<defs><path id="p" d="M0 0L1 1"/></defs><use href="#p"/>',
  ]) {
    const g = importSvg(`<svg viewBox="0 0 100 100">${source}</svg>`);
    expect(() =>
      mathParts(g.tree, "art", {}, { graphic: g, size: 1, drawing: { draw: 0.5 } }),
    ).toThrow("explicit geometric paths");
  }
});
it("interpolates explicit part colors from their declared base role", () => {
  const graphic = typesetMath("{{a}}", { a: "2" });
  const motion = compileMotion(
    {
      kind: "tween",
      target: "f.a",
      property: "role",
      to: "#ffffff",
      duration: 1000,
      easing: "linear",
    },
    { "f.a": { role: "#000000" } },
  );
  const pose = sampleMotion(motion, 500),
    result = nodes(mathParts(graphic.tree, "f", pose, { graphic, size: 30, ink: (role) => role }));
  expect(result.find((n) => n.tag === "path")?.attrs["fill"]).toBe("#808080ff");
});
it("preserves inherited paint opacity during construction without multiplying overridden paint values", () => {
  const graphic = importSvg(
    '<svg viewBox="0 0 100 100"><g fill-opacity="20%"><rect width="10" height="10"/><circle r="5" fill-opacity="0.4"/></g></svg>',
  );
  const result = nodes(
    mathParts(graphic.tree, "art", {}, { graphic, size: 1, drawing: { fillProgress: 0.5 } }),
  );
  expect(result.find((n) => n.tag === "rect")?.attrs["fill-opacity"]).toBeCloseTo(0.1);
  expect(result.find((n) => n.tag === "circle")?.attrs["fill-opacity"]).toBeCloseTo(0.2);
});
it("reveals arrow heads only when the drawn or trimmed shaft reaches its endpoint", () => {
  const stage = compileStage({ nodes: [{ id: "a", kind: "arrow", width: 100, height: 0 }] });
  const head = (pose: StageContext["pose"]) =>
    nodes(renderStage(stage, { ...context, ...(pose ? { pose } : {}) })).find(
      (n) => n.tag === "path" && n.attrs["data-stage-contour"] === "true",
    )?.attrs["marker-end"];
  expect(head({ a: { draw: 0.1 } })).toBeUndefined();
  expect(head({ a: { trimEnd: 0.5 } })).toBeUndefined();
  expect(head({ a: { draw: 1 } })).toBeDefined();
});
it("keeps source opacity percentages and inheritance independent from animated part opacity", () => {
  const g = importSvg(
    '<svg viewBox="0 0 100 100"><g opacity="40%"><g id="part" opacity="inherit"><rect width="10" height="10"/></g></g></svg>',
  );
  const result = nodes(
    mathParts(g.tree, "art", { "art.part": { opacity: 0.5 } }, { graphic: g, size: 1 }),
  );
  expect(result.find((n) => n.attrs["data-math-part"] === "part")?.attrs["opacity"]).toBeCloseTo(
    0.2,
  );
  for (const value of ["calc(20% + 20%)", "1e999", "unknown"])
    expect(() =>
      importSvg(`<svg viewBox="0 0 10 10"><rect opacity="${value}" width="1" height="1"/></svg>`),
    ).toThrow("opacity");
});

it("crossfades numeric visibility consistently for marks, formula parts and outlines", () => {
  const stage = compileStage({
    nodes: [
      { id: "g", kind: "group", visible: 0.5 },
      {
        id: "p",
        kind: "rect",
        parent: "g",
        visible: 0.5,
        opacity: 0.4,
        selectable: true,
        label: "Cell",
      },
    ],
  });
  const tree = nodes(renderStage(stage, { ...context, selection: ["p"] }));
  expect(tree.find((n) => n.attrs["data-stage-node"] === "p")?.attrs["opacity"]).toBeCloseTo(0.1);
  expect(
    tree.find((n) => n.tag === "rect" && n.attrs["pointer-events"] === "none")?.attrs["opacity"],
  ).toBeCloseTo(0.08);
  const g = typesetMath("{{a}}+1", { a: "x" });
  const parts = nodes(
    mathParts(g.tree, "f", { "f.a": { visible: 0.5, opacity: 0.4 } }, { graphic: g, size: 30 }),
  );
  expect(parts.find((n) => n.attrs["data-math-part"] === "a")?.attrs["opacity"]).toBeCloseTo(0.2);
});

it.each([
  [2, 0.5, 0.5],
  [-1, -1, 0],
  [2, 0.25, 0.25],
])("clamps inherited visibility before multiplying (%s, %s)", (parent, child, alpha) => {
  const stage = compileStage({
    nodes: [
      { id: "g", kind: "group", visible: parent },
      { id: "p", kind: "rect", parent: "g", visible: child },
    ],
  });
  const tree = nodes(renderStage(stage, context));
  expect(tree.find((n) => n.attrs["data-stage-node"] === "p")?.attrs["opacity"]).toBe(alpha);
});
