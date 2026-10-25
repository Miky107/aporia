// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { Quaternion } from "three";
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
  width: 640,
  height: 360,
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
const input = {
    viewports: [
      {
        id: "v",
        mode: "3d",
        box: [0, 0, 600, 360],
        camera: { position: [0, 0, 10], target: [0, 0, 0] },
      },
    ],
    nodes: [{ id: "space", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } }],
  },
  states = {
    a: { "space.part": { quaternion: [0, 0, 0, 1] } },
    b: { "space.part": { quaternion: [0, 0, Math.SQRT1_2, Math.SQRT1_2] } },
    c: { "space.part": { quaternion: [0, 0, 1, 0] } },
  },
  options = {
    context,
    spatial: mountStageSpatial,
    clock: { now: () => 0, request: () => 1, cancel: () => {} },
  };
it("carries an interrupted native quaternion and a rolled camera through a prepared version", () => {
  const old = mountStage(document.createElement("div"), input, {
      ...options,
      presentation: { initial: "a", states },
    }),
    next = mountStage(document.createElement("div"), input, {
      ...options,
      presentation: { initial: "c", states },
    });
  old.present("b", true);
  old.seek(0.5);
  old.restoreCamera("v", {
    position: [0, 0, 10],
    target: [0, 0, 0],
    quaternion: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
  });
  const appearance = old.appearance?.();
  if (!appearance) throw new Error("missing appearance");
  next.prepareHandoff?.(appearance)?.commit();
  expect(next.snapshot()).toMatchObject({
    "space.part": {
      quaternion: [
        0,
        0,
        expect.closeTo(Math.sin(Math.PI / 8), 12),
        expect.closeTo(Math.cos(Math.PI / 8), 12),
      ],
    },
    "_camera.v": {
      quaternion: [0, 0, expect.closeTo(Math.SQRT1_2, 12), expect.closeTo(Math.SQRT1_2, 12)],
    },
  });
  const graph = vi.mocked(createGraph).mock.results.at(-1)?.value as
      ReturnType<typeof createGraph> | undefined,
    part = graph?.byId.get("part");
  if (!part) throw new Error("missing native piece");
  const rotation = new Quaternion().setFromRotationMatrix(part.wrapper.matrix);
  expect(rotation.z).toBeCloseTo(Math.sin(Math.PI / 8));
  expect(rotation.w).toBeCloseTo(Math.cos(Math.PI / 8));
  next.seek(1);
  expect(next.snapshot()).toEqual(states.c);
  old.dispose();
  next.dispose();
});
it("drops reader-held native poses when a new presentation handoff commits", () => {
  const definition = {
    ...input,
    nodes: [
      {
        id: "space",
        kind: "space3d",
        scene: { pick: true, objects: [{ id: "part", shape: "box", position: ["p", 0, 0] }] },
        manipulate: [
          { object: "part", param: "p", axis: "x", min: 0, max: 100, label: "Position" },
        ],
      },
    ],
  };
  const handoffStates = {
    a: { "space.part": { position: [50, 0, 0] } },
    b: { "space.part": { position: [200, 0, 0] } },
  };
  const shared = { ...options, context: { ...context, params: { p: 0 } } };
  const prior = mountStage(document.createElement("div"), definition, {
    ...shared,
    presentation: { initial: "a", states: handoffStates },
  });
  const next = mountStage(document.createElement("div"), definition, {
    ...shared,
    presentation: { initial: "b", states: handoffStates },
  });
  next.input?.({ p: 10 });
  const appearance = prior.appearance?.();
  if (!appearance) throw new Error("missing appearance");
  next.prepareHandoff?.(appearance)?.commit();
  next.update({ width: 601 });
  next.seek(1);
  expect(next.snapshot()["space.part"]?.["position"]).toEqual([200, 0, 0]);
  prior.dispose();
  next.dispose();
});
