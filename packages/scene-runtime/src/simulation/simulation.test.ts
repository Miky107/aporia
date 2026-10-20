import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RenderError } from "../props/read.js";
import type { SimulationSpec } from "../spec-extensions.js";
import { createSimulationCache, runSimulation, sampleAt, simulationKey, simulationSeries } from "./index.js";

const make = (over: Partial<SimulationSpec>): SimulationSpec => ({
  state: { x: 1, v: 0 },
  step: { x: "v", v: "-x" },
  integrator: "rk4",
  dt: 0.01,
  horizon: 10,
  ...over,
});
const energy = "0.5*x^2 + 0.5*v^2";
const get = (sim: SimulationSpec, name: string): Float64Array => {
  const s = simulationSeries(runSimulation(sim, {}), name);
  if (!s) throw new Error("missing series");
  return s;
};
const drift = (sim: SimulationSpec): number => {
  const e = get({ ...sim, conserved: [energy] }, "conserved.0");
  return Math.max(...Array.from(e, (v) => Math.abs(v - 0.5)));
};

describe("simulation", () => {
  it("rk4 conserves harmonic energy and beats euler", () => {
    const rk = drift(make({}));
    expect(rk).toBeLessThan(1e-6);
    expect(drift(make({ integrator: "euler" }))).toBeGreaterThan(rk);
  });

  it("matches exponential decay", () => {
    const sim = make({ state: { x: 2 }, step: { x: "-$k*x" } });
    const traj = runSimulation(sim, { k: 0.5 });
    expect(sampleAt(traj, "x", 4)).toBeCloseTo(2 * Math.exp(-2), 6);
    expect(simulationSeries(traj, "x")?.length).toBe(1001);
  });

  it("is deterministic, also with a seeded discrete step", () => {
    const sim = make({ state: { x: 0 }, step: { x: "x + rand" }, integrator: "discrete", dt: 1, horizon: 20, seed: 7 });
    expect(get(sim, "x")).toEqual(get(sim, "x"));
    expect(get({ ...sim, seed: 8 }, "x")).not.toEqual(get(sim, "x"));
  });

  it("filters observed series and exposes one series per conserved check", () => {
    const traj = runSimulation(make({ observe: ["x", "t"], conserved: [energy, "x"] }), {});
    expect(Object.keys(traj.series).sort()).toEqual(["conserved.0", "conserved.1", "t", "x"]);
  });

  it("throws on too many steps and on divergence", () => {
    expect(() => runSimulation(make({ dt: 0.0001 }), {})).toThrow(RenderError);
    expect(() => runSimulation(make({ state: { x: 1 }, step: { x: "x*x*x" }, horizon: 50 }), {})).toThrow(RenderError);
  });

  it("samples with clamping", () => {
    const traj = runSimulation(make({ state: { x: 0 }, step: { x: "1" }, horizon: 2, dt: 0.5 }), {});
    expect(sampleAt(traj, "x", -1)).toBe(0);
    expect(sampleAt(traj, "x", 0.75)).toBeCloseTo(0.75, 12);
    expect(sampleAt(traj, "x", 99)).toBeCloseTo(2, 12);
    expect(sampleAt(traj, "nope", 1)).toBeNaN();
  });

  it("caches by key and stays bounded", () => {
    const cache = createSimulationCache(2);
    const sim = make({ horizon: 1 });
    expect(cache.get(sim, {})).toBe(cache.get({ ...sim }, {}));
    cache.get({ ...sim, horizon: 2 }, {});
    cache.get({ ...sim, horizon: 3 }, {});
    expect(cache.size()).toBe(2);
    expect(simulationKey(sim, { a: 1, b: 2 })).toBe(simulationKey(sim, { b: 2, a: 1 }));
    expect(simulationKey(sim, {})).not.toBe(simulationKey({ ...sim, dt: 0.02 }, {}));
  });

  it("property: stable decay is finite and series have steps+1 points", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.1, max: 3, noNaN: true }), fc.integer({ min: 1, max: 200 }), (k, n) => {
        const sim = make({ state: { x: 1 }, step: { x: "-$k*x" }, dt: 0.01, horizon: n * 0.01 });
        const traj = runSimulation(sim, { k });
        expect(traj.steps).toBe(n);
        for (const s of Object.values(traj.series)) {
          expect(s.length).toBe(n + 1);
          expect(Array.from(s).every(Number.isFinite)).toBe(true);
        }
      }),
    );
  });
});
