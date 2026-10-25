import { expect, it } from "vitest";
import { compileStage, resolveStage, type StageContext } from "../index.js";
import { importSvg } from "../assets/svg.js";
import { mathParts } from "../render/math-parts.js";
import { toSvgString } from "@aporia/scene-runtime";
const context: StageContext = {
  width: 390,
  height: 260,
  locale: "en",
  params: {},
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#3388bb",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
it.each(["text", "number", "axes", "image", "primitive", "space3d"])(
  "refuses unsupported fractional construction on %s",
  (kind) => {
    const node = {
      id: "mark",
      kind,
      ...(kind === "space3d" ? { scene: { objects: [{ id: "part", shape: "box" }] } } : {}),
    };
    const stage = compileStage({ nodes: [node] });
    expect(() => resolveStage(stage, { ...context, pose: { mark: { draw: 0.5 } } })).toThrow(
      "contour construction is unsupported",
    );
    expect(() => resolveStage(stage, { ...context, pose: { mark: { trimEnd: 0.5 } } })).toThrow(
      "contour construction is unsupported",
    );
  },
);
it("checks construction inherited through a group while retaining ordinary geometric contour support", () => {
  const stage = compileStage({
    nodes: [
      { id: "group", kind: "group" },
      { id: "label", kind: "text", text: "Label", parent: "group" },
    ],
  });
  expect(() => resolveStage(stage, { ...context, pose: { group: { draw: 0.5 } } })).toThrow(
    "unsupported for text",
  );
  const line = compileStage({ nodes: [{ id: "line", kind: "line", width: 100, height: 0 }] });
  expect(() => resolveStage(line, { ...context, pose: { line: { draw: 0.5 } } })).not.toThrow();
});
it("rejects malformed direct drag bindings while keeping dollar expressions on the coordinate", () => {
  expect(() =>
    compileStage({
      nodes: [{ id: "mark", kind: "circle", x: "$p", label: "Position", drag: { x: "$p" } }],
    }),
  ).toThrow("parameter name");
  expect(() =>
    compileStage({
      nodes: [{ id: "mark", kind: "circle", x: "$p", label: "Position", drag: { x: "p" } }],
    }),
  ).not.toThrow();
});
it("hides whole imported objects and parts without requiring a contour for SVG text", () => {
  const graphic = importSvg('<svg viewBox="0 0 40 20"><text id="label">Name</text></svg>');
  const hidden = mathParts(graphic.tree, "art", {}, { graphic, size: 1, drawing: { draw: 0 } });
  expect(hidden.attrs["display"]).toBe("none");
  const part = mathParts(graphic.tree, "art", { "art.label": { draw: 0 } }, { graphic, size: 1 });
  expect(part.children[0]).toMatchObject({ attrs: { display: "none" } });
  expect(() => mathParts(graphic.tree, "art", {}, { graphic, size: 1 })).not.toThrow();
  expect(() =>
    mathParts(graphic.tree, "art", {}, { graphic, size: 1, drawing: { draw: 0.5 } }),
  ).toThrow("explicit geometric paths");
});
it("keeps referenced definitions updated when their containing painted part is hidden", () => {
  const graphic = importSvg(
    '<svg viewBox="0 0 40 20"><g id="hidden"><defs><clipPath id="crop"><rect width="20" height="20"/></clipPath></defs><text>Name</text></g><rect width="40" height="20" clip-path="url(#crop)"/></svg>',
  );
  const render = (draw: number) =>
    toSvgString(
      mathParts(
        graphic.tree,
        "art",
        {
          "art.hidden": { draw },
          "art.crop": { x: 10 },
        },
        { graphic, size: 1 },
      ),
    );
  expect(render(0)).toContain('transform="matrix(1 0 0 1 10 0)"');
  expect(render(1)).toContain('transform="matrix(1 0 0 1 10 0)"');
});
