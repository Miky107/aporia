// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { mountStage } from "./mount.js";
import { parameterHandoffs } from "./parameter-handoff.js";
import { compileStage } from "../compile.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 390,
  height: 260,
  locale: "en",
  params: { p: 10 },
  theme: { ink: "#111", muted: "#888", accent: "#38b", tension: "#c75", background: "#fff" },
};
it("yields a moving actor to an external quantity input while unrelated choreography continues", () => {
  const host = document.createElement("div"),
    onParam = vi.fn();
  const handle = mountStage(
    host,
    {
      nodes: [
        { id: "point", kind: "circle", x: "p", label: "Position", drag: { x: "p" } },
        { id: "other", kind: "circle", y: 20 },
      ],
    },
    {
      context,
      onParam,
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: {
        initial: "a",
        states: {
          a: {},
          b: {
            point: { x: 100, y: 100 },
            other: { y: 100 },
          },
        },
      },
    },
  );
  handle.present("b", true);
  handle.seek(0.5);
  const middle = handle.snapshot()["point"]?.["y"];
  handle.input?.({ p: 70 });
  handle.seek(1);
  expect(host.querySelector('[data-stage-node="point"]')?.getAttribute("transform")).toBe(
    `matrix(1 0 0 1 70 ${String(middle)})`,
  );
  expect(handle.snapshot()["other"]?.["y"]).toBe(100);
  expect(onParam).not.toHaveBeenCalled();
  handle.present("a");
  expect(host.querySelector('[data-stage-node="point"]')?.getAttribute("transform")).toBe(
    "matrix(1 0 0 1 70 0)",
  );
  handle.dispose();
});
it("captures a native piece's current appearance without muting unrelated actors", () => {
  const stage = compileStage({
    nodes: [
      {
        id: "world",
        kind: "space3d",
        scene: { pick: true, objects: [{ id: "piece", shape: "box", position: ["p", 2, 3] }] },
        manipulate: [
          { object: "piece", param: "p", axis: "x", min: 0, max: 100, label: "Position" },
        ],
      },
    ],
  });
  const current = { ...context, pose: { "world.piece": { position: [30, 4, 5] } } };
  expect(parameterHandoffs(stage, current, { p: 20 })).toEqual([
    {
      id: "world.piece",
      properties: [],
      piece: { param: "p", axis: 0, position: [30, 4, 5] },
    },
  ]);
  expect(parameterHandoffs(stage, current, { p: 10 }, [])).toEqual([]);
});
it("keeps an existing transition intact through authored parameter preflight and rollback", () => {
  const definition = {
    nodes: [{ id: "point", kind: "circle", x: "p", label: "Position", drag: { x: "p" } }],
  };
  const options = {
    context,
    clock: { now: () => 0, request: () => 1, cancel: () => {} },
    presentation: { initial: "a", states: { a: {}, b: { point: { x: 100 } } } },
  };
  const control = mountStage(document.createElement("div"), definition, options),
    candidate = mountStage(document.createElement("div"), definition, options);
  for (const handle of [control, candidate]) {
    handle.present("b", true);
    handle.seek(0.25);
  }
  candidate.update({ params: { p: 20 } });
  expect(() => candidate.preparePresentation?.("missing", true)).toThrow(
    "unknown stage presentation",
  );
  candidate.update({ params: context.params });
  for (const handle of [control, candidate]) handle.seek(0.75);
  expect(candidate.snapshot()).toEqual(control.snapshot());
  control.dispose();
  candidate.dispose();
});
it("yields every linked actor before a direct gesture's parameter echo", () => {
  const host = document.createElement("div");
  const handle = mountStage(
    host,
    {
      nodes: ["first", "second"].map((id) => ({
        id,
        kind: "circle",
        x: "p",
        label: id,
        drag: { x: "p" },
      })),
    },
    {
      context,
      onParam: (name, value) => {
        handle.input?.({ [name]: value });
      },
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: {
        initial: "a",
        states: { a: {}, b: { first: { x: 100 }, second: { x: 200 } } },
      },
    },
  );
  handle.present("b", true);
  handle.seek(0.5);
  host
    .querySelector('[data-stage-node="first"]')
    ?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  handle.seek(1);
  const positions = ["first", "second"].map((id) =>
    host.querySelector(`[data-stage-node="${id}"]`)?.getAttribute("transform"),
  );
  expect(positions[0]).toBe("matrix(1 0 0 1 56 0)");
  expect(positions[1]).toBe(positions[0]);
  handle.dispose();
});
it("lets external quantities reclaim expression-backed tracker and vector properties", () => {
  const host = document.createElement("div");
  const handle = mountStage(
    host,
    {
      nodes: [
        { id: "time", kind: "tracker", value: "$p" },
        { id: "vector", kind: "tracker", value: ["2*$p", 1] },
        { id: "point", kind: "circle", x: "2*$p", y: 12 },
        { id: "other", kind: "circle", x: 8 },
      ],
    },
    {
      context,
      clock: { now: () => 0, request: () => 1, cancel: () => {} },
      presentation: {
        initial: "a",
        states: {
          a: {},
          b: {
            time: { value: 100 },
            vector: { value: [200, 1] },
            point: { x: 200 },
            other: { x: 100 },
          },
        },
      },
    },
  );
  handle.present("b", true);
  handle.seek(0.5);
  handle.input?.({ p: 30 });
  handle.seek(1);
  expect(host.querySelector('[data-stage-node="point"]')?.getAttribute("transform")).toBe(
    "matrix(1 0 0 1 60 12)",
  );
  expect(handle.snapshot()["time"]?.["value"]).toBeUndefined();
  expect(handle.snapshot()["vector"]?.["value"]).toBeUndefined();
  expect(handle.snapshot()["other"]?.["x"]).toBe(100);
  handle.dispose();
});
it("distinguishes viewport locals from same-named tracker parameters", () => {
  const stage = compileStage({
    nodes: [
      { id: "time", kind: "tracker", value: "viewportWidth" },
      { id: "position", kind: "circle", x: "viewportWidth", y: "$viewportWidth" },
      {
        id: "points",
        kind: "polygon",
        points: [
          ["viewportWidth", 0],
          [0, 1],
          [1, 0],
        ],
      },
    ],
  });
  const inputs = parameterHandoffs(stage, context, { viewportWidth: 30 });
  expect(inputs).toEqual([
    { id: "time", properties: ["value"] },
    { id: "position", properties: ["y"] },
    { id: "points", properties: ["points"] },
  ]);
});
