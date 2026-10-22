import type { Space3dProps } from "@aporia/core/generated";
import type { Scope, Space3dOptions } from "./api.js";

/** Scope for the fixtures: `flexion` turns the tibia and the ACL, `force` stretches the arrow, `k` ripples the surface. */
export const SCOPE: Scope = { flexion: 30, force: 2, k: 3 };

/** Every shape at least once, a hidden object, a group with a child, and expressions that read the scope. */
export const SPEC: Space3dProps = {
  camera: { position: [4, 3, 5], target: [0, 0, 0], fov: 40, orbit: true },
  grid: true,
  pick: true,
  caption: "Knee",
  objects: [
    {
      id: "femur",
      shape: "cylinder",
      radius: 0.3,
      height: 3,
      position: [0, 1.5, 0],
      material: "bone",
      label: "Femur",
    },
    {
      id: "tibia",
      shape: "cylinder",
      radius: 0.3,
      height: 3,
      position: [0, -1.5, 0],
      rotation: [0, 0, "$flexion * pi / 180"],
      pivot: [0, 0, 0],
      material: "bone",
      label: "Tibia",
    },
    {
      id: "acl",
      shape: "tube",
      path: [
        [-0.2, 0, 0],
        ["0.2 * cos($flexion*pi/180)", -0.4, 0],
      ],
      radius: 0.05,
      material: "accent",
      label: "ACL",
    },
    {
      id: "f",
      shape: "arrow",
      from: [0, 0, 0],
      to: [0, "$force", 0],
      material: "tension",
      label: "Force",
    },
    {
      id: "cube",
      shape: "box",
      size: [1, 1, 1],
      position: [2, 0, 0],
      material: "glass",
      visible: false,
    },
    {
      id: "ball",
      shape: "sphere",
      radius: 0.5,
      segments: 12,
      position: [-2, 0, 0],
      material: "metal",
    },
    { id: "cone", shape: "cone", radius: 0.4, height: 1, position: [0, 0, 2], material: "wood" },
    { id: "ring", shape: "torus", radius: 0.8, tube: 0.1, position: [0, 0, -2], material: "steel" },
    { id: "floor", shape: "plane", size: [4, 4], position: [0, -2, 0], material: "concrete" },
    {
      id: "axis",
      shape: "line",
      path: [
        [0, 0, 0],
        [1, 1, 0],
        [2, 0, 1],
      ],
      material: "ink",
    },
    {
      id: "cloud",
      shape: "points",
      path: [
        [0, 1, 0],
        [1, 1, 1],
      ],
      material: "ink",
    },
    {
      id: "plate",
      shape: "extrude",
      outline: [
        [0, 0],
        [1, 0],
        [0.5, 1],
      ],
      depth: 0.2,
      material: "plastic",
    },
    {
      id: "vase",
      shape: "lathe",
      profile: [
        [0.2, 0],
        [0.4, 1],
        [0.1, 2],
      ],
      segments: 12,
      material: "glass",
    },
    {
      id: "wave",
      shape: "surface",
      z: "0.2 * sin(x * $k) * cos(y)",
      xRange: [-3, 3],
      yRange: [-3, 3],
      resolution: 8,
      material: "fluid",
    },
    {
      id: "helix",
      shape: "parametric",
      r: ["cos(t)", "sin(t)", "t / 4"],
      tRange: [0, 6.28],
      samples: 16,
      radius: 0.03,
      material: "wire",
    },
    {
      id: "h2o",
      shape: "molecule",
      atoms: [
        { el: "O", pos: [0, 0, 0] },
        { el: "H", pos: [0.76, 0.59, 0] },
        { el: "H", pos: [-0.76, 0.59, 0] },
      ],
      bonds: [
        [0, 1, 1],
        [0, 2, 1],
      ],
    },
    { id: "tag", shape: "label", text: "Tag", position: [0, 2, 0], material: "ink" },
    {
      id: "group",
      shape: "group",
      position: [3, 0, 0],
      children: [
        {
          id: "child",
          shape: "box",
          size: [0.5, 0.5, 0.5],
          position: [0, 1, 0],
          material: "muted",
        },
      ],
    },
  ],
};

/** Mount options for the fixtures: the sample scope, English, motion allowed. */
export const OPTIONS: Space3dOptions = {
  scope: SCOPE,
  reducedMotion: false,
  text: { locale: "en" },
};

/** A spec of `count` plain boxes, for the object-count limit. */
export const boxes = (count: number): Space3dProps => ({
  objects: Array.from({ length: count }, (_, i) => ({
    id: `b${String(i)}`,
    shape: "box" as const,
  })),
});

/** A spec of `count` surfaces at the maximum sampling, for the vertex budget (about 14,600 vertices each). */
export const walls = (count: number): Space3dProps => ({
  objects: Array.from({ length: count }, (_, i) => ({
    id: `w${String(i)}`,
    shape: "surface" as const,
    z: "0",
    resolution: 120,
  })),
});
