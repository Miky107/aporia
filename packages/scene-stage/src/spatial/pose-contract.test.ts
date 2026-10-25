import { expect, it } from "vitest";
import { compileStage } from "../compile.js";
import { resolveStage } from "../resolve/index.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 640,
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
function stage(objects: unknown[]) {
  return compileStage({ nodes: [{ id: "world", kind: "space3d", scene: { objects } }] });
}
it("refuses ignored 2D properties on native pieces while accepting actual world transforms", () => {
  const compiled = stage([{ id: "part", shape: "box" }]);
  expect(() => resolveStage(compiled, { ...context, pose: { "world.part": { x: 5 } } })).toThrow(
    "unsupported native spatial property: x",
  );
  expect(() =>
    resolveStage(compiled, { ...context, pose: { "world.part": { position: [5, 0, 0] } } }),
  ).not.toThrow();
  expect(() =>
    resolveStage(compiled, { ...context, pose: { "world.missing": { opacity: 0 } } }),
  ).toThrow("unknown native spatial object");
});
it("validates group children and identities before a native view can mount", () => {
  const check = (objects: unknown[]) => resolveStage(stage(objects), context);
  expect(() =>
    check([
      {
        id: "group",
        shape: "group",
        children: [
          {
            id: "bad",
            shape: "line",
            points: [
              [0, 0, 0],
              [1, 1, 1],
            ],
          },
        ],
      },
    ]),
  ).toThrow("points");
  expect(() =>
    check([{ id: "group", shape: "group", children: [{ id: "bad", shape: "unknown" }] }]),
  ).toThrow();
  expect(() =>
    check([
      { id: "same", shape: "box" },
      { id: "group", shape: "group", children: [{ id: "same", shape: "box" }] },
    ]),
  ).toThrow("ambiguous native spatial object");
  expect(() =>
    check([{ id: "part", shape: "box", children: [{ id: "ignored", shape: "box" }] }]),
  ).toThrow("children require");
});
it("refuses unsupported SVG clipping on a native panel or its ancestors", () => {
  const mask = { id: "mask", kind: "circle", definition: true },
    world = { id: "world", kind: "space3d", scene: { objects: [{ id: "part", shape: "box" }] } };
  expect(() => compileStage({ nodes: [mask, { ...world, clip: "mask" }] })).toThrow(
    "viewport clipping",
  );
  expect(() =>
    compileStage({
      nodes: [mask, { id: "group", kind: "group", mask: "mask" }, { ...world, parent: "group" }],
    }),
  ).toThrow("viewport clipping");
});
it("bounds native hierarchy depth and aggregate objects inside a spatial scene", () => {
  let object: Record<string, unknown> = { id: "last", shape: "box" };
  for (let i = 0; i < 14; i++)
    object = { id: `group${String(i)}`, shape: "group", children: [object] };
  expect(() => resolveStage(stage([object]), context)).toThrow("depth budget");
  const many = Array.from({ length: 400 }, (_, i) => ({ id: `part${String(i)}`, shape: "box" }));
  expect(() =>
    resolveStage(stage([{ id: "group", shape: "group", children: many }]), context),
  ).toThrow("object budget");
});
it("validates hierarchy before allocating a spatial adapter and refuses projected ancestors", () => {
  const source = {
      id: "source",
      kind: "space3d",
      scene: { objects: [{ id: "part", shape: "box" }] },
    },
    destination = {
      id: "destination",
      kind: "space3d",
      parent: "projected",
      scene: { objects: [{ id: "part", shape: "box" }] },
    };
  expect(() =>
    compileStage({
      nodes: [
        source,
        { id: "projected", kind: "group", project: { space: "source", object: "part" } },
        destination,
      ],
    }),
  ).toThrow("native canvas or its ancestors");
  const compiled = stage([{ id: "part", shape: "box" }]);
  expect(() => resolveStage(compiled, { ...context, pose: { "world.part": { role: 3 } } })).toThrow(
    "role must be a string",
  );
});
it.each([{ position: [0, 0, 4] }, { target: [0, 0, 0] }, { fov: 40 }])(
  "refuses ignored native camera framing: %j",
  (camera) => {
    expect(() =>
      compileStage({
        nodes: [
          {
            id: "world",
            kind: "space3d",
            scene: {
              camera,
              objects: [{ id: "part", shape: "box" }],
            },
          },
        ],
      }),
    ).toThrow("framing belongs to viewports.camera");
  },
);
it("requires authored accessible names for pickable native pieces", () => {
  expect(() =>
    compileStage({
      nodes: [
        {
          id: "world",
          kind: "space3d",
          scene: { pick: true, objects: [{ id: "internal", shape: "box" }] },
        },
      ],
    }),
  ).toThrow("requires a localized label");
});
it("does not require selection labels on deliberately excluded decorative objects", () => {
  expect(() =>
    compileStage({
      nodes: [
        {
          id: "world",
          kind: "space3d",
          scene: {
            pick: true,
            objects: [
              { id: "helper", shape: "box", pick: false },
              {
                id: "group",
                shape: "group",
                pick: false,
                children: [{ id: "child", shape: "sphere", pick: true }],
              },
              { id: "part", shape: "box", label: "Part" },
            ],
          },
        },
      ],
    }),
  ).not.toThrow();
});
