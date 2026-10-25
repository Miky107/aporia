import { expect, it } from "vitest";
import { createGraph, disposeGraph } from "@aporia/scene-3d/kernel";
import { createSpatialCamera } from "./camera.js";
import { projectSpatial } from "./projection.js";
import { SpatialPanel } from "./panel.js";
import { applySpatialPose } from "./pose.js";
const theme = {
  ink: "#111111",
  muted: "#888888",
  accent: "#3388bb",
  tension: "#cc7755",
  background: "#ffffff",
  dark: false,
};
it("anchors to transformed group geometry, camera projection and inherited visual alpha", () => {
  const graph = createGraph(
      {
        objects: [
          {
            id: "group",
            shape: "group",
            position: [1, 0, 0],
            rotation: [0, 0, 0.2],
            opacity: 0.5,
            children: [
              { id: "part", shape: "box", size: [2, 1, 0.5], scale: [1, 2, 1], opacity: 0.6 },
            ],
          },
        ],
      },
      {},
      theme,
    ),
    camera = createSpatialCamera(
      {
        id: "view",
        mode: "3d",
        projection: "perspective",
        box: [20, 30, 400, 300],
        center: [0, 0],
        scale: 1,
        camera: { position: [0, 0, 10], target: [0, 0, 0], fov: 45 },
      },
      4 / 3,
    ),
    panel = new SpatialPanel(
      { x: 20, y: 30, width: 400, height: 300 },
      [0.8, 0.2, -0.2, 0.8, 20, 10],
    );
  applySpatialPose(graph, "world", {});
  const view = { graph, camera, panel },
    request = { object: "part", point: [0, 0, 0] },
    top = required(projectSpatial(view, { ...request, anchor: "top" })),
    bottom = required(projectSpatial(view, { ...request, anchor: "bottom" })),
    left = required(projectSpatial(view, { ...request, anchor: "left" })),
    right = required(projectSpatial(view, { ...request, anchor: "right" })),
    center = required(projectSpatial(view, { ...request, anchor: "center" }));
  expect(top.y).toBeLessThan(bottom.y);
  expect(left.x).toBeLessThan(right.x);
  expect(center.x).toBeCloseTo((left.x + right.x) / 2);
  expect(center.y).toBeCloseTo((top.y + bottom.y) / 2);
  expect(center.opacity).toBeCloseTo(0.3);
  expect(projectSpatial(view, { object: "group", point: [0, 0, 0], anchor: "top" })).toBeDefined();
  applySpatialPose(graph, "world", { "world.group": { visible: 0 } });
  expect(projectSpatial(view, { ...request, anchor: "origin" })).toBeUndefined();
  expect(projectSpatial(view, { ...request, anchor: "top" })).toBeUndefined();
  disposeGraph(graph);
});
it("refuses unknown, empty, clipped or behind-camera geometry rather than inventing an anchor", () => {
  const graph = createGraph(
      {
        objects: [
          { id: "empty", shape: "group" },
          { id: "behind", shape: "box", position: [0, 0, 20] },
        ],
      },
      {},
      theme,
    ),
    camera = createSpatialCamera(
      {
        id: "view",
        mode: "3d",
        projection: "perspective",
        box: [0, 0, 400, 300],
        center: [0, 0],
        scale: 1,
        camera: { position: [0, 0, 10], target: [0, 0, 0], fov: 45 },
      },
      4 / 3,
    ),
    view = { graph, camera, panel: new SpatialPanel({ x: 0, y: 0, width: 400, height: 300 }) };
  applySpatialPose(graph, "world", {});
  for (const object of ["missing", "empty", "behind"])
    expect(projectSpatial(view, { object, point: [0, 0, 0], anchor: "top" })).toBeUndefined();
  expect(
    projectSpatial(view, { object: "behind", point: [0, 0, 0], anchor: "origin" }),
  ).toBeUndefined();
  expect(() =>
    projectSpatial(view, { object: "behind", point: [0, Infinity, 0], anchor: "origin" }),
  ).toThrow("invalid");
  disposeGraph(graph);
});

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Missing expected geometric projection");
  return value;
}

it("keeps valid geometry anchors for horizontal and vertical lines and isolated points", () => {
  const graph = createGraph(
      {
        objects: [
          {
            id: "horizontal",
            shape: "line",
            path: [
              [-1, 0, 0],
              [1, 0, 0],
            ],
          },
          {
            id: "vertical",
            shape: "line",
            path: [
              [0, -1, 0],
              [0, 1, 0],
            ],
          },
          { id: "point", shape: "points", path: [[0, 0, 0]] },
        ],
      },
      {},
      theme,
    ),
    camera = createSpatialCamera(
      {
        id: "view",
        mode: "3d",
        projection: "perspective",
        box: [0, 0, 400, 300],
        center: [0, 0],
        scale: 1,
        camera: { position: [0, 0, 10], target: [0, 0, 0], fov: 45 },
      },
      4 / 3,
    ),
    view = { graph, camera, panel: new SpatialPanel({ x: 0, y: 0, width: 400, height: 300 }) };
  applySpatialPose(graph, "world", {});
  for (const object of ["horizontal", "vertical", "point"])
    for (const anchor of ["center", "left", "right", "top", "bottom"] as const)
      expect(projectSpatial(view, { object, point: [0, 0, 0], anchor })).toBeDefined();
  disposeGraph(graph);
});
