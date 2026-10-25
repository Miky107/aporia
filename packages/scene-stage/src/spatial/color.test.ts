import { expect, it } from "vitest";
import type { Mesh, MeshStandardMaterial } from "three";
import { createGraph, disposeGraph, setEmphasis } from "@aporia/scene-3d/kernel";
import { applySpatialPose, spatialOpacity } from "./pose.js";
import { spatialBaseline } from "./baseline.js";
import { compileStage } from "../compile.js";
import { styledContext } from "../render/palette.js";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
import { StagePlayer } from "../playback.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 400,
  height: 300,
  params: {},
  locale: "en",
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#3388bb",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
const scene = {
  objects: [
    {
      id: "group",
      shape: "group" as const,
      children: [{ id: "part", shape: "box" as const, material: "accent" as const }],
    },
  ],
};
const stage = compileStage({
  palette: { quantity: { light: "#ff0000", dark: "#00ff00" } },
  nodes: [{ id: "world", kind: "space3d", scene }],
});
it("inherits semantic colors, restores intrinsic colors and keeps mesh identity", () => {
  const graph = createGraph(scene, {}, { ...context.theme, dark: false }),
    child = required(graph.byId.get("part")),
    mesh = child.content as Mesh,
    material = mesh.material as MeshStandardMaterial,
    original = material.color.clone(),
    frame = { "world.group": { role: "quantity" } };
  expect(applySpatialPose(graph, "world", frame, styledContext(stage, context).theme)).toBe(true);
  expect(material.color.getHexString()).toBe("ff0000");
  setEmphasis(mesh, "selected", context.theme.accent);
  expect(material.emissiveIntensity).toBeGreaterThan(0.1);
  applySpatialPose(
    graph,
    "world",
    frame,
    styledContext(stage, { ...context, theme: { ...context.theme, mode: "dark" } }).theme,
  );
  setEmphasis(mesh, "none", context.theme.accent);
  expect(material.color.getHexString()).toBe("00ff00");
  expect(material.emissive.getHexString()).toBe("00ff00");
  applySpatialPose(
    graph,
    "world",
    { "world.group": { role: "quantity" }, "world.part": { role: "#0000ff" } },
    styledContext(stage, context).theme,
  );
  expect(material.color.getHexString()).toBe("0000ff");
  applySpatialPose(
    graph,
    "world",
    { "world.group": { role: "" }, "world.part": { role: "" } },
    context.theme,
  );
  expect(material.color.equals(original)).toBe(true);
  expect(child.content).toBe(mesh);
  disposeGraph(graph);
});
it("reconstructs inherited colors without relying on a previous presentation", () => {
  const graph = createGraph(scene, {}, { ...context.theme, dark: false }),
    material = (required(graph.byId.get("part")).content as Mesh).material as MeshStandardMaterial;
  const player = new StagePlayer(
    { initial: "base", states: { base: {}, colored: { "world.group": { role: "quantity" } } } },
    { now: () => 0, request: () => 0, cancel: () => {} },
    {
      base: () => spatialBaseline(stage, context),
      apply: (frame) => {
        applySpatialPose(graph, "world", frame, styledContext(stage, context).theme);
      },
    },
  );
  player.go("colored");
  expect(material.color.getHexString()).toBe("ff0000");
  player.go("base");
  expect(material.color.getHexString()).toBe("3388bb");
  expect(spatialBaseline(stage, context)["world.part"]?.["role"]).toBe("");
  player.dispose();
  disposeGraph(graph);
});

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Expected spatial entry");
  return value;
}

it("reports paint alpha once and lets explicit child colors override transparent inheritance", () => {
  const graph = createGraph(scene, {}, { ...context.theme, dark: false }),
    child = required(graph.byId.get("part"));
  applySpatialPose(graph, "world", { "world.group": { role: "#ff000080" } }, context.theme);
  expect(spatialOpacity(child)).toBeCloseTo(128 / 255);
  applySpatialPose(graph, "world", { "world.group": { role: "#ff000000" } }, context.theme);
  expect(child.content.visible).toBe(false);
  expect(spatialOpacity(child)).toBe(0);
  expect(spatialOpacity(required(graph.byId.get("group")))).toBe(0);
  applySpatialPose(
    graph,
    "world",
    { "world.group": { role: "#ff000000" }, "world.part": { role: "#0000ff" } },
    context.theme,
  );
  expect(child.content.visible).toBe(true);
  expect(spatialOpacity(child)).toBe(1);
  expect(spatialOpacity(required(graph.byId.get("group")))).toBe(1);
  disposeGraph(graph);
});

it("reaches absolute hex color endpoints while the figure remains open", () => {
  let frame: MotionFrame = {};
  const player = new StagePlayer(
    {
      initial: "blue",
      states: {
        blue: { "world.part": { role: "#3366ff" } },
        orange: { "world.part": { role: "#ee6633" } },
      },
    },
    { now: () => 0, request: () => 0, cancel: () => {} },
    {
      base: () => spatialBaseline(stage, context),
      apply: (next) => {
        frame = next;
      },
    },
  );
  expect(() => {
    player.go("orange", true);
  }).not.toThrow();
  player.seek(0.5);
  expect(frame["world.part"]?.["role"]).toBe("#916699ff");
  player.seek(1);
  expect(frame["world.part"]?.["role"]).toBe("#ee6633");
  player.dispose();
});
