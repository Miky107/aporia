import { expect, it } from "vitest";
import { Ray, Vector3, Matrix4 } from "three";
import { axisCoordinate, modelAxis, snapParameter } from "./drag-axis.js";
import { compileStage } from "../compile.js";
it("converts the ray onto a scaled and rotated model axis", () => {
  const matrix = new Matrix4()
    .makeRotationZ(Math.PI / 2)
    .multiply(new Matrix4().makeScale(2, 1, 1));
  const axis = modelAxis(matrix, "x");
  expect(
    axisCoordinate(new Ray(new Vector3(0, 6, 10), new Vector3(0, 0, -1)), new Vector3(), axis),
  ).toBeCloseTo(3);
  expect(
    axisCoordinate(
      new Ray(new Vector3(0, 0, 10), new Vector3(0, 0, -1)),
      new Vector3(),
      new Vector3(0, 0, 1),
    ),
  ).toBeUndefined();
  expect(axisCoordinate(new Ray(), new Vector3(), new Vector3())).toBeUndefined();
});
it("snaps around the model minimum and bounds an overshooting pointer", () => {
  expect(snapParameter(0.36, { min: 0.2, max: 0.6, step: 0.05 })).toBeCloseTo(0.35);
  expect(snapParameter(100, { min: 0.2, max: 0.6, step: 0 })).toBe(0.6);
});
it("requires direct model binding and pickable pieces", () => {
  const scene = {
    nodes: [
      {
        id: "world",
        kind: "space3d",
        scene: { pick: true, objects: [{ id: "part", shape: "box", position: ["p", 0, 0] }] },
        manipulate: [{ object: "part", axis: "x", param: "p", label: "Position" }],
      },
    ],
  };
  expect(() => compileStage(scene)).not.toThrow();
  expect(() =>
    compileStage({
      ...scene,
      nodes: [
        {
          ...scene.nodes[0],
          manipulate: [{ object: "part", axis: "y", param: "p", label: "Position" }],
        },
      ],
    }),
  ).toThrow("directly bind");
});
it("refuses manipulation of pieces excluded directly or through a parent group", () => {
  for (const objects of [
    [{ id: "part", shape: "box", position: ["p", 0, 0], pick: false }],
    [
      {
        id: "parent",
        shape: "group",
        pick: false,
        children: [{ id: "part", shape: "box", position: ["p", 0, 0], pick: true }],
      },
    ],
  ])
    expect(() =>
      compileStage({
        nodes: [
          {
            id: "world",
            kind: "space3d",
            scene: { pick: true, objects },
            manipulate: [{ object: "part", axis: "x", param: "p", label: "Position" }],
          },
        ],
      }),
    ).toThrow("must be pickable");
});

it("rejects a zero initial camera quaternion before mounting a renderer", () => {
  expect(() =>
    compileStage({
      viewports: [
        {
          id: "v",
          box: [0, 0, 300, 200],
          mode: "3d",
          camera: { position: [0, 0, 7], target: [0, 0, 0], quaternion: [0, 0, 0, 0] },
        },
      ],
      nodes: [
        {
          id: "world",
          kind: "space3d",
          viewport: "v",
          scene: { objects: [{ id: "part", shape: "box" }] },
        },
      ],
    }),
  ).toThrow("zero quaternion");
});
