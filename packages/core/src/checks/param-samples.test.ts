import { expect, it } from "vitest";
import { paramSamples } from "./param-samples.js";
import { CHECK_LIMITS } from "./types.js";
it("checks the same attainable model quantities that controls expose", () => {
  const model = {
    kind: "custom" as const,
    checks: [],
    params: { p: { init: 0, range: [0, 1], step: 0.6 } },
  };
  expect(paramSamples(model, 1, CHECK_LIMITS)["p"]).toBe(0.6);
});
it("retains scientific parameter values and derived calculations", () => {
  const model = {
    kind: "custom" as const,
    checks: [],
    params: { p: { init: 3e-9, range: [0, 1e-8], step: 1e-9 } },
    derived: { scaled: "$p * 1000000000" },
  };
  expect(paramSamples(model, undefined, CHECK_LIMITS)).toEqual({ p: 3e-9, scaled: 3 });
  expect(paramSamples(model, 1, CHECK_LIMITS)).toEqual({ p: 1e-8, scaled: 10 });
});
