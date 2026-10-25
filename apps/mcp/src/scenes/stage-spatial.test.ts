import { expect, it } from "vitest";
import { compileStage, type StageContext } from "@aporia/scene-stage";
import { validateStageSpatial } from "./stage-spatial.js";
const context: StageContext = {
  width: 640,
  height: 400,
  locale: "en",
  params: {},
  theme: {
    ink: "#111111",
    muted: "#888888",
    accent: "#118899",
    tension: "#aa5533",
    background: "#ffffff",
  },
};
it("checks actual expressions and aggregate geometry before saving spatial compositions", async () => {
  const stage = (objects: unknown[]) =>
    compileStage({ nodes: [{ id: "world", kind: "space3d", scene: { objects } }] });
  await expect(
    validateStageSpatial(
      stage([{ id: "s", shape: "surface", r: ["u", "v", "stageTime"], resolution: 4 }]),
      context,
    ),
  ).resolves.toBeUndefined();
  await expect(
    validateStageSpatial(stage([{ id: "s", shape: "surface", z: "unknown" }]), context),
  ).rejects.toThrow();
  const many = Array.from({ length: 4 }, (_, i) => ({
    id: `s${String(i)}`,
    shape: "surface",
    resolution: 120,
    z: "0",
  }));
  await expect(validateStageSpatial(stage(many), context)).rejects.toThrow("vertices");
});
