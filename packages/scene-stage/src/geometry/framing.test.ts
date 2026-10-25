import { expect, it } from "vitest";
import {
  compileStage,
  baseStageFrame,
  frame2d,
  stageViewports,
  type StageContext,
} from "../index.js";
const context: StageContext = {
  width: 390,
  height: 300,
  locale: "en",
  params: { x: 100 },
  theme: {
    ink: "#111111",
    accent: "#3388aa",
    muted: "#888888",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
const spec = {
  viewports: [{ id: "detail", box: [0, 0, 600, 300], fit: { objects: ["part"], margin: 20 } }],
  nodes: [
    { id: "root", kind: "group", x: 1000, scaleX: 2, scaleY: 2 },
    { id: "part", kind: "rect", parent: "root", x: "x", width: 100, height: 50 },
  ],
};
it("frames real transformed bounds and follows changed quantities in a narrow viewport", () => {
  const stage = compileStage(spec),
    pose = frame2d(stage, context, { view: "detail", objects: ["part"], margin: 20 });
  expect(pose).toEqual({ value: [1300, 50], scaleX: 1.75 });
  const matrix = stageViewports(stage, context)[0]?.matrix;
  expect(matrix?.[0]).toBe(1.75);
  expect(baseStageFrame(stage, context)["_camera.detail"]).toEqual(pose);
  expect(
    frame2d(
      stage,
      { ...context, params: { x: 200 } },
      { view: "detail", objects: ["part"], margin: 20 },
    )?.value,
  ).toEqual([1500, 50]);
});
it("lets explicit presentation and reader cameras override automatic framing", () => {
  const stage = compileStage(spec),
    result = stageViewports(stage, {
      ...context,
      pose: { "_camera.detail": { value: [0, 0], scaleX: 3 } },
    });
  expect(result[0]?.matrix).toEqual([3, 0, 0, 3, 195, 150]);
  expect(() =>
    compileStage({
      ...spec,
      viewports: [{ id: "v", box: [0, 0, 100, 100], fit: { objects: ["absent"] } }],
    }),
  ).toThrow("unknown stage reference");
});
it("refuses ambiguous spatial viewport fit", () => {
  expect(() =>
    compileStage({
      ...spec,
      viewports: [{ id: "v", box: [0, 0, 100, 100], mode: "3d", fit: { objects: ["part"] } }],
    }),
  ).toThrow("2D view");
});
it("excludes hidden descendants but reserves construction geometry for a stable frame", () => {
  const stage = compileStage({
    nodes: [
      { id: "g", kind: "group" },
      { id: "near", kind: "rect", parent: "g", width: 10, height: 10, draw: 0 },
      { id: "far", kind: "rect", parent: "g", x: 10000, width: 10, height: 10, visible: 0 },
    ],
  });
  expect(frame2d(stage, context, { view: "main", objects: ["g"] })).toEqual({
    value: [5, 5],
    scaleX: 25.2,
  });
});
