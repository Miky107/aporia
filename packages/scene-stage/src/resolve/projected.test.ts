import { overlay } from "../render/overlays.js";
import { expect, it } from "vitest";
import { compileStage, resolveStage, renderStage, type StageContext } from "../index.js";
const context: StageContext = {
  width: 390,
  height: 300,
  locale: "en",
  params: { p: 4 },
  theme: {
    ink: "#111111",
    accent: "#3388aa",
    muted: "#888888",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
const spec = {
  nodes: [
    { id: "world", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } },
    {
      id: "label",
      kind: "text",
      text: "Point",
      project: { space: "world", object: "part", point: ["p", 0, 0], offset: [5, 6] },
      x: 10,
      y: 20,
      scaleX: 2,
      rotate: 90,
    },
  ],
};
function find(
  tree: ReturnType<typeof renderStage>,
  id: string,
): ReturnType<typeof renderStage> | undefined {
  if (tree.attrs["data-stage-node"] === id) return tree;
  for (const c of tree.children) {
    if (typeof c === "object") {
      const found = find(c, id);
      if (found) return found;
    }
  }
  return undefined;
}
it("uses the actual expression point for visibility and local annotation transforms", () => {
  const stage = compileStage(spec),
    current = {
      ...context,
      project: (_space: string, _object: string | undefined, point: readonly number[]) =>
        point[0] === 4 ? { x: 100, y: 50, opacity: 0.4 } : undefined,
    };
  const label = resolveStage(stage, current).find((n) => n.source.id === "label");
  expect(label?.transform[4]).toBe(115);
  expect(label?.transform[5]).toBe(76);
  expect(label?.transform[1]).toBeCloseTo(2);
  const painted = find(renderStage(stage, current), "label");
  expect(painted?.attrs["display"]).toBe("inline");
  expect(painted?.attrs["opacity"]).toBe(0.4);
  const hidden = find(renderStage(stage, { ...current, params: { p: -1 } }), "label");
  expect(hidden?.attrs["display"]).toBe("none");
  expect(hidden?.attrs["aria-hidden"]).toBe("true");
  const transparent = find(
    renderStage(stage, { ...context, project: () => ({ x: 10, y: 20, opacity: 0 }) }),
    "label",
  );
  expect(transparent?.attrs["display"]).toBe("none");
  expect(transparent?.attrs["aria-hidden"]).toBe("true");
});

it("uses the same visibility and fading for selected annotation outlines", () => {
  const stage = compileStage(spec),
    selection = ["label"];
  for (const point of [undefined, { x: 10, y: 20, opacity: 0 }, { x: 10, y: 20, opacity: 0.4 }]) {
    const current = { ...context, selection, project: () => point },
      label = resolveStage(stage, current).find((n) => n.source.id === "label");
    if (!label) throw new Error("missing label");
    const marks = overlay(label, current);
    if (!point || point.opacity === 0) expect(marks).toEqual([]);
    else expect(marks[0]?.attrs["opacity"]).toBeCloseTo(0.32);
  }
});
