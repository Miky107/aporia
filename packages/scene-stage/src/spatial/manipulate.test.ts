// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import type * as Kernel from "@aporia/scene-3d/kernel";
import { createGraph } from "@aporia/scene-3d/kernel";
import { mountStage } from "../browser/mount.js";
import { mountStageSpatial } from "./index.js";
import type { StageContext } from "../types.js";
vi.mock("@aporia/scene-3d/kernel", async (original) => {
  const actual = await original<typeof Kernel>();
  return {
    ...actual,
    createGraph: vi.fn(actual.createGraph),
    createWebGLRenderer: () => ({ setSize: vi.fn(), draw: vi.fn(), dispose: vi.fn() }),
  };
});
const context: StageContext = {
  width: 600,
  height: 360,
  locale: "en",
  params: { p: 0 },
  parameterRanges: { p: { min: -4, max: 4, step: 0.1 } },
  theme: {
    ink: "#111111",
    accent: "#3388aa",
    muted: "#888888",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
const spec = {
  responsive: false,
  viewports: [
    {
      id: "view",
      mode: "3d",
      box: [0, 0, 600, 360],
      projection: "perspective",
      camera: { position: [0, 0, 10], target: [0, 0, 0] },
    },
  ],
  nodes: [
    {
      id: "space",
      kind: "space3d",
      scene: { pick: true, objects: [{ id: "part", shape: "box", position: ["p", 0, 0] }] },
      manipulate: [
        { object: "part", axis: "x", param: "p", label: "Position", min: -4, max: 4, step: 0.1 },
      ],
    },
  ],
};
it.each([
  { method: "exact", start: 10, target: 30, value: 2 },
  { method: "same-value exact", start: 2, target: 30, value: 2 },
  { method: "keyboard", start: 0, target: 2, value: 1.1 },
  { method: "bounded keyboard", start: 10, target: 30, value: 4 },
])(
  "keeps native $method input faithful to the direct model coordinate",
  ({ method, start, target, value }) => {
    const host = document.createElement("div"),
      onParam = vi.fn();
    const handle = mountStage(host, spec, {
      context: {
        ...context,
        params: { p: start },
        parameterRanges: { p: { min: -40, max: 40, step: 0.1 } },
      },
      spatial: mountStageSpatial,
      onParam,
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: {
        initial: "a",
        states: {
          a: {},
          b: { "space.part": { position: [target, 6, 8] } },
        },
      },
    });
    handle.present("b", true);
    handle.seek(0.5);
    if (method.includes("exact")) handle.input?.({ p: value });
    else
      host
        .querySelector("[data-stage-piece]")
        ?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    if (!method.includes("exact")) expect(onParam).toHaveBeenLastCalledWith("p", value, true);
    handle.seek(1);
    expect(handle.snapshot()["space.part"]?.["position"]).toEqual([value, 3, 4]);
    const graph = vi.mocked(createGraph).mock.results.at(-1)?.value as
        ReturnType<typeof createGraph> | undefined,
      entry = graph?.byId.get("part");
    expect(entry?.wrapper.matrix.elements[12]).toBe(value);
    handle.dispose();
  },
);
function pointer(canvas: HTMLCanvasElement, type: string, x: number, y: number): void {
  canvas.dispatchEvent(
    Object.assign(
      new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }),
      { pointerId: 1 },
    ),
  );
}
it("yields an animated piece from its displayed position for pointer and keyboard", () => {
  const host = document.createElement("div"),
    onParam = vi.fn(),
    onSelect = vi.fn();
  const handle = mountStage(host, spec, {
    context,
    spatial: mountStageSpatial,
    onParam,
    onSelect,
    clock: { now: () => 0, request: () => 1, cancel: () => {} },
    presentation: { initial: "a", states: { a: {}, b: { "space.part": { position: [2, 4, 0] } } } },
  });
  handle.present("b", true);
  handle.seek(0.5);
  const canvas = host.querySelector("canvas");
  if (!canvas) throw new Error("missing canvas");
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 360 }) as DOMRect;
  canvas.setPointerCapture = vi.fn();
  const point = handle.project("space", "part");
  if (!point) throw new Error("missing projected piece");
  pointer(canvas, "pointerdown", point.x, point.y);
  expect(onParam).toHaveBeenLastCalledWith("p", 1, false);
  pointer(canvas, "pointermove", point.x + 30, point.y);
  pointer(canvas, "pointerup", point.x + 30, point.y);
  const value = onParam.mock.calls.at(-1)?.[1] as number;
  expect(value).toBeGreaterThan(0);
  expect(onParam).toHaveBeenLastCalledWith("p", value, true);
  expect(handle.snapshot()["space.part"]?.["position"]).toEqual([value, 2, 0]);
  handle.seek(0.9);
  expect(handle.project("space", "part")?.x).toBeGreaterThan(point.x);
  expect(handle.project("space", "part")?.y).toBeCloseTo(point.y);
  const button = host.querySelector<HTMLButtonElement>("[data-stage-piece]");
  if (!button) throw new Error("missing keyboard piece");
  button.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
  );
  expect(onParam).toHaveBeenLastCalledWith("p", expect.closeTo(value + 0.1), true);
  handle.dispose();
  expect(host.querySelector("button")).toBeNull();
});
it("removes hidden pieces from keyboard access and restores them without remounting", () => {
  const host = document.createElement("div");
  const handle = mountStage(host, spec, {
    context,
    spatial: mountStageSpatial,
    presentation: { initial: "a", states: { a: {}, b: { "space.part": { opacity: 0 } } } },
  });
  const button = host.querySelector<HTMLButtonElement>("button");
  if (!button) throw new Error("missing keyboard piece");
  expect(button.hidden).toBe(false);
  handle.present("b");
  expect(button.hidden).toBe(true);
  expect(button.disabled).toBe(true);
  handle.present("a");
  expect(button.hidden).toBe(false);
  handle.dispose();
});
it("keeps decorative objects and excluded group descendants out of the keyboard selection order", () => {
  const host = document.createElement("div");
  const handle = mountStage(
    host,
    {
      viewports: spec.viewports,
      nodes: [
        {
          id: "world",
          kind: "space3d",
          scene: {
            pick: true,
            objects: [
              { id: "helper", shape: "box", pick: false },
              {
                id: "guide",
                shape: "group",
                pick: false,
                children: [{ id: "tick", shape: "box", pick: true }],
              },
              { id: "part", shape: "box", label: "Part" },
            ],
          },
        },
      ],
    },
    { context, spatial: mountStageSpatial },
  );
  expect(
    [...host.querySelectorAll("[data-stage-piece]")].map((button) => button.textContent),
  ).toEqual(["Part"]);
  handle.dispose();
});
it("hides projected marks along with a hidden spatial piece", () => {
  const host = document.createElement("div");
  const handle = mountStage(
    host,
    {
      ...spec,
      nodes: [
        ...spec.nodes,
        { id: "label", kind: "text", text: "Point", project: { space: "space", object: "part" } },
      ],
    },
    {
      context,
      spatial: mountStageSpatial,
      presentation: { initial: "a", states: { a: {}, b: { "space.part": { visible: 0 } } } },
    },
  );
  const label = () => host.querySelector('[data-stage-node="label"]');
  expect(label()?.getAttribute("display")).toBe("inline");
  handle.present("b");
  expect(label()?.getAttribute("display")).toBe("none");
  expect(label()?.getAttribute("aria-hidden")).toBe("true");
  handle.dispose();
});

it("picks and drags through a scaled and rotated panel rather than its screen bounding rectangle", () => {
  const host = document.createElement("div"),
    onParam = vi.fn(),
    input = {
      ...spec,
      nodes: [
        { id: "group", kind: "group", affine: [0.6, 0.3, -0.3, 0.6, 80, 20] },
        ...spec.nodes.map((node) => ({ ...node, parent: "group" })),
      ],
    };
  const handle = mountStage(host, input, { context, spatial: mountStageSpatial, onParam });
  const canvas = host.querySelector("canvas");
  if (!canvas) throw new Error("Missing canvas");
  canvas.getBoundingClientRect = () => ({ left: -28, top: 20, width: 468, height: 396 }) as DOMRect;
  canvas.setPointerCapture = vi.fn();
  const start = handle.project("space", "part");
  if (!start) throw new Error("Missing projected piece");
  pointer(canvas, "pointerdown", start.x, start.y);
  expect(onParam).toHaveBeenCalledWith("p", 0, false);
  pointer(canvas, "pointermove", start.x + 30, start.y + 15);
  pointer(canvas, "pointerup", start.x + 30, start.y + 15);
  expect(onParam.mock.calls.at(-1)?.[1]).toBeGreaterThan(0);
  handle.dispose();
});
