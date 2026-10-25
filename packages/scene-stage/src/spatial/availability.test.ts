// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import type * as Kernel from "@aporia/scene-3d/kernel";
import { mountStage, type StageContext } from "../index.js";
import { mountStageSpatial } from "./index.js";
vi.mock("@aporia/scene-3d/kernel", async (original) => ({
  ...(await original<typeof Kernel>()),
  createWebGLRenderer: () => ({ setSize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }),
}));
const context: StageContext = {
  width: 1200,
  height: 400,
  locale: "en",
  params: {},
  theme: {
    ink: "#111111",
    accent: "#3388bb",
    muted: "#888888",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
const nodes = [
  { id: "world", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } },
];
it.each([
  { world: { visible: 0 } },
  { world: { opacity: 0 } },
  { world: { scaleX: 0 } },
  { world: { x: 2000 } },
  { "world.part": { visible: 0 } },
  { "world.part": { role: "#11223300" } },
])("reports availability only when the current spatial representation can be used: %j", (pose) => {
  const onSpatial = vi.fn(),
    handle = mountStage(
      document.createElement("div"),
      { nodes },
      { context, spatial: mountStageSpatial, onSpatial },
    );
  expect(handle.hasSpatial?.()).toBe(true);
  handle.update({ pose });
  expect(handle.hasSpatial?.()).toBe(false);
  expect(onSpatial).toHaveBeenLastCalledWith(false);
  handle.update({ pose: {} });
  expect(handle.hasSpatial?.()).toBe(true);
  expect(onSpatial).toHaveBeenCalledTimes(3);
  handle.update({ width: 900 });
  expect(onSpatial).toHaveBeenCalledTimes(3);
  handle.dispose();
  expect(handle.hasSpatial?.()).toBe(false);
});
it("fits initial geometry to the actual narrow viewport inside a wide composition", () => {
  const handle = mountStage(
    document.createElement("div"),
    {
      responsive: false,
      viewports: [{ id: "space", mode: "3d", box: [0, 0, 300, 400] }],
      nodes: [
        {
          id: "world",
          kind: "space3d",
          scene: {
            objects: [
              { id: "left", shape: "sphere", radius: 0.2, position: [-5, 0, 0] },
              { id: "right", shape: "sphere", radius: 0.2, position: [5, 0, 0] },
            ],
          },
        },
      ],
    },
    { context, spatial: mountStageSpatial },
  );
  for (const id of ["left", "right"]) {
    const projected = handle.project("world", id);
    expect(projected, `${id} should fit the allocated panel`).toBeDefined();
    expect(projected?.x).toBeGreaterThanOrEqual(0);
    expect(projected?.x).toBeLessThanOrEqual(300);
  }
  handle.dispose();
});
it("omits a camera action for fixed or empty spatial panels", () => {
  const empty = mountStage(
    document.createElement("div"),
    {
      nodes: [
        { id: "world", kind: "space3d", scene: { objects: [{ id: "empty", shape: "group" }] } },
      ],
    },
    { context, spatial: mountStageSpatial },
  );
  expect(empty.hasSpatial?.()).toBe(false);
  empty.dispose();
  const fixed = mountStage(
    document.createElement("div"),
    {
      nodes: [
        {
          ...nodes[0],
          scene: { camera: { orbit: false }, objects: [{ id: "part", shape: "box" }] },
        },
      ],
    },
    { context, spatial: mountStageSpatial },
  );
  expect(fixed.hasSpatial?.()).toBe(false);
  fixed.dispose();
});
