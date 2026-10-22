import { describe, expect, it } from "vitest";
import type { SceneSpec } from "../../contracts.js";
import { validateScene } from "../index.js";
import { catalog, riemannSpec } from "../testing/fixtures.js";
import { declaredParams, interactionCount } from "./params.js";

type Interaction = NonNullable<SceneSpec["interaction"]>[number];
const drag = (k: number): Interaction => ({
  kind: "drag",
  label: `shot ${String(k)}`,
  capture: "f",
  sets: "n",
});

describe("drags are not controls", () => {
  it("counts sliders but not drags, and declares a 2D drag's setsY", () => {
    const spec: SceneSpec = {
      ...riemannSpec,
      model: {
        ...riemannSpec.model,
        params: { ...riemannSpec.model.params, m: { init: 1, range: [0, 2] } },
      },
      interaction: [
        { kind: "slider", label: "n", sets: "n" },
        ...Array.from({ length: 8 }, (_, k) => drag(k)),
        { kind: "drag", label: "both", capture: "f", sets: "n", setsY: "m" },
      ],
    };
    expect(interactionCount(spec)).toBe(1);
    expect(declaredParams(spec).has("m")).toBe(true);
    const ids = validateScene(spec, catalog).violations.map((v) => v.rule);
    expect(ids).not.toContain("max-controls");
    expect(ids).not.toContain("interaction-resolves-to-param");
  });
});
