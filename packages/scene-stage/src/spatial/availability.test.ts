// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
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
afterEach(() => {
  vi.unstubAllGlobals();
});
it.each([
  { world: { visible: 0 } },
  { world: { opacity: 0 } },
  { world: { draw: 0 } },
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
it.each(["axes", "grid"])("keeps camera access when only the %s backdrop is drawn", (backdrop) => {
  const handle = mountStage(
    document.createElement("div"),
    {
      nodes: [
        {
          id: "world",
          kind: "space3d",
          scene: { [backdrop]: true, objects: [{ id: "empty", shape: "group" }] },
        },
      ],
    },
    { context, spatial: mountStageSpatial },
  );
  expect(handle.hasSpatial?.()).toBe(true);
  handle.dispose();
});
it("keeps a fixed camera fixed on keyboard input while leaving object selection accessible", () => {
  const host = document.createElement("div"),
    onCamera = vi.fn(),
    onSelect = vi.fn();
  const handle = mountStage(
    host,
    {
      nodes: [
        {
          id: "world",
          kind: "space3d",
          scene: {
            camera: { orbit: false },
            pick: true,
            objects: [{ id: "part", shape: "box", label: "Component" }],
          },
        },
      ],
    },
    { context, spatial: mountStageSpatial, onCamera, onSelect },
  );
  const panel = host.querySelector<HTMLElement>("[data-stage-space]"),
    button = host.querySelector<HTMLButtonElement>("[data-stage-piece]");
  if (!panel || !button) throw new Error("missing spatial controls");
  panel.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
  );
  button.click();
  expect(onCamera).not.toHaveBeenCalled();
  expect(button.getAttribute("aria-label")).toBe("Component");
  expect(panel.tabIndex).toBe(-1);
  expect(onSelect).toHaveBeenCalledWith("world.part");
  handle.dispose();
});
it("keeps selection buttons separate from the camera keyboard target", () => {
  const jobs: FrameRequestCallback[] = [],
    onCamera = vi.fn(),
    onSelect = vi.fn();
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    jobs.push(cb);
    return jobs.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const host = document.createElement("div"),
    handle = mountStage(
      host,
      {
        nodes: [
          {
            id: "world",
            kind: "space3d",
            scene: { pick: true, objects: [{ id: "part", shape: "box", label: "Component" }] },
          },
        ],
      },
      { context, spatial: mountStageSpatial, onCamera, onSelect },
    );
  const panel = host.querySelector<HTMLElement>("[data-stage-space]"),
    button = host.querySelector<HTMLButtonElement>("[data-stage-piece]");
  if (!panel || !button) throw new Error("missing spatial controls");
  button.click();
  const key = () =>
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true });
  button.dispatchEvent(key());
  jobs.splice(0).forEach((cb) => {
    cb(0);
  });
  expect(onSelect).toHaveBeenCalledWith("world.part");
  expect(onCamera).not.toHaveBeenCalled();
  panel.dispatchEvent(key());
  jobs.splice(0).forEach((cb) => {
    cb(16);
  });
  expect(onCamera).toHaveBeenCalledOnce();
  handle.dispose();
});
