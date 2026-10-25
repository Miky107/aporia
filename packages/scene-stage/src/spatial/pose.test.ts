import { expect, it } from "vitest";
import type { Mesh } from "three";
import { createGraph, disposeGraph } from "@aporia/scene-3d/kernel";
import { applySpatialPose } from "./pose.js";
const theme = {
  ink: "#111111",
  muted: "#888888",
  accent: "#3388bb",
  tension: "#cc7755",
  background: "#ffffff",
  dark: false,
};
it("propagates group opacity and fractional visibility without rebuilding child geometry", () => {
  const graph = createGraph(
    {
      objects: [
        {
          id: "group",
          shape: "group",
          opacity: 0.5,
          children: [{ id: "part", shape: "box", opacity: 0.4 }],
        },
      ],
    },
    {},
    theme,
  );
  const child = graph.byId.get("part"),
    mesh = child?.content as Mesh;
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  const pose = { "world.part": { visible: 0.5 } };
  applySpatialPose(graph, "world", { ...pose, "world.group": { visible: 0.5 } });
  expect(material?.opacity).toBeCloseTo(0.05);
  expect(material?.transparent).toBe(true);
  applySpatialPose(graph, "world", { ...pose, "world.group": { visible: 1 } });
  expect(material?.opacity).toBeCloseTo(0.1);
  expect(child?.content).toBe(mesh);
  applySpatialPose(graph, "world", { "world.group": { visible: 0 } });
  expect(child?.wrapper.visible).toBe(false);
  expect(material?.opacity).toBe(0);
  applySpatialPose(graph, "world", {});
  expect(material?.opacity).toBeCloseTo(0.2);
  disposeGraph(graph);
});
