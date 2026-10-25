// @vitest-environment jsdom
import { expect, it } from "vitest";
import { Vector2 } from "three";
import { createGraph, disposeGraph, pickAt } from "@aporia/scene-3d/kernel";
import { applySpatialPose } from "./pose.js";
import { projectSpatial } from "./projection.js";
import { createSpatialCamera } from "./camera.js";
import { SpatialPanel } from "./panel.js";
import { updatePieceKeys } from "./piece-controls.js";
import type { SpatialParts } from "./parts.js";
const theme = {
  ink: "#111111",
  muted: "#888888",
  accent: "#3388bb",
  tension: "#cc7755",
  background: "#ffffff",
  dark: false,
};
it("fades linked annotations and removes transparent paint from picking and keyboard access", () => {
  const graph = createGraph({ pick: true, objects: [{ id: "part", shape: "box" }] }, {}, theme),
    camera = createSpatialCamera(
      {
        id: "view",
        mode: "3d",
        box: [0, 0, 400, 300],
        center: [0, 0],
        scale: 1,
        projection: "perspective",
        camera: { position: [0, 0, 10], target: [0, 0, 0], fov: 45 },
      },
      4 / 3,
    ),
    element = document.createElement("div"),
    button = document.createElement("button");
  button.dataset["stagePiece"] = "part";
  element.append(button);
  const parts = { graph, element } as unknown as SpatialParts,
    view = { graph, camera, panel: new SpatialPanel({ x: 0, y: 0, width: 400, height: 300 }) },
    request = { object: "part", point: [0, 0, 0], anchor: "origin" as const };
  applySpatialPose(graph, "world", { "world.part": { role: "#ff000080" } }, theme);
  expect(projectSpatial(view, request)?.opacity).toBeCloseTo(128 / 255);
  expect(pickAt(new Vector2(), camera, graph.root)).toBe("part");
  applySpatialPose(graph, "world", { "world.part": { role: "#ff000000" } }, theme);
  updatePieceKeys(parts);
  expect(projectSpatial(view, request)).toBeUndefined();
  expect(pickAt(new Vector2(), camera, graph.root)).toBeUndefined();
  expect(button.hidden).toBe(true);
  expect(button.disabled).toBe(true);
  applySpatialPose(graph, "world", {}, theme);
  updatePieceKeys(parts);
  expect(button.hidden).toBe(false);
  expect(button.disabled).toBe(false);
  disposeGraph(graph);
});
