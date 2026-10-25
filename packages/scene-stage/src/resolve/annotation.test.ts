import { expect, it } from "vitest";
import { importSvg } from "../assets/svg.js";
import { compileStage, resolveStage, type StageContext } from "../index.js";
const context: StageContext = {
  width: 400,
  height: 300,
  locale: "en",
  params: {},
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#3388bb",
    tension: "#cc7755",
    background: "#ffffff",
  },
  project: () => ({ x: 200, y: 100, opacity: 0.4 }),
};
function stage(anchor: string) {
  return compileStage({
    nodes: [
      { id: "world", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } },
      {
        id: "label",
        kind: "text",
        text: "Measured label",
        x: 7,
        y: -5,
        rotate: 90,
        scaleX: 1.5,
        project: { space: "world", object: "part", anchor, margin: 10, offset: [3, 4] },
      },
    ],
  });
}
it("aligns rotated and scaled annotation ink outside its source with explicit offsets retained", () => {
  const right = resolveStage(stage("right"), context).find((n) => n.source.id === "label")?.bounds;
  expect(right?.x).toBeCloseTo(220);
  expect(Number(right?.y) + Number(right?.height) / 2).toBeCloseTo(99);
  const top = resolveStage(stage("top"), context).find((n) => n.source.id === "label")?.bounds;
  expect(Number(top?.x) + Number(top?.width) / 2).toBeCloseTo(210);
  expect(Number(top?.y) + Number(top?.height)).toBeCloseTo(89);
});
it("refuses contradictory authored point and geometry-anchor definitions", () => {
  expect(() =>
    compileStage({
      nodes: [
        { id: "label", kind: "text", project: { space: "world", point: [0, 0, 0], anchor: "top" } },
      ],
    }),
  ).toThrow("point or a geometry anchor");
});

it("measures curved annotation ink after rotation instead of rotating its old bounding rectangle", () => {
  const graphic = importSvg('<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="10"/></svg>'),
    stage = compileStage({
      nodes: [
        { id: "world", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } },
        {
          id: "label",
          kind: "svg",
          asset: "art",
          width: 40,
          height: 40,
          rotate: 45,
          project: { space: "world", object: "part", anchor: "right", margin: 10 },
        },
      ],
    });
  const label = resolveStage(stage, {
    ...context,
    prepared: { math: {}, primitives: {}, graphics: { label: graphic } },
  }).find((n) => n.source.id === "label");
  expect(label?.bounds.x).toBeCloseTo(210);
  expect(label?.bounds.width).toBeCloseTo(20);
});
