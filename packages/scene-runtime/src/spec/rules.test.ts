import type { SceneSpec } from "@aporia/core";
import { describe, expect, it } from "vitest";
import { sineSpec, withPrimitives } from "../test-fixtures.js";
import { specProblems } from "../validate.js";
import { splitSpec } from "./split.js";

/** A sine figure with `n` points to drag in 2D, each on its own pair of params. */
function shots(n: number): unknown {
  const ids = Array.from({ length: n }, (_, k) => k);
  const base = sineSpec();
  const params = Object.fromEntries(
    ids.flatMap((k) => [
      [`a${String(k)}`, { init: 1, range: [0, 6] }],
      [`b${String(k)}`, { init: 0, range: [-1, 1] }],
    ]),
  );
  const points = ids.map((k) => ({
    type: "point",
    id: `s${String(k)}`,
    on: "ax",
    at: { x: `$a${String(k)}`, y: `$b${String(k)}` },
  }));
  const spec = withPrimitives(base, ...points);
  return {
    ...spec,
    model: { ...spec.model, params: { ...spec.model.params, ...params } },
    interaction: [
      ...(spec.interaction ?? []),
      ...ids.map((k) => ({
        kind: "drag",
        label: `shot ${String(k)}`,
        capture: `s${String(k)}`,
        sets: `a${String(k)}`,
        setsY: `b${String(k)}`,
      })),
    ],
  };
}

const problems = (raw: unknown): readonly string[] => {
  const { core, ext, extended } = splitSpec(raw);
  return specProblems(core as SceneSpec, ext, extended);
};

describe("interaction limits", () => {
  it("lets up to eight 2D drags sit beside a slider: drags are not controls", () => {
    expect(problems(shots(8)).filter((p) => p.startsWith("interaction"))).toEqual([]);
  });

  it("rejects a ninth drag", () => {
    expect(problems(shots(9))).toContainEqual(
      expect.stringContaining("9 drag interactions, at most 8"),
    );
  });
});
