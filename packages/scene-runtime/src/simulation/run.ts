import { RenderError } from "../props/read.js";
import type { Params } from "../model/types.js";
import type { SimulationSpec } from "../spec-extensions.js";
import { conservedName, isConservedName, compileSimulation } from "./compile.js";
import { INTEGRATORS } from "./integrators.js";
import { MAX_SIM_STATE, MAX_SIM_STEPS } from "./limits.js";
import { mulberry32 } from "./prng.js";
import type { Trajectory } from "./types.js";

const EPS = 1e-9;

/** O(1) number of fixed steps, validated against the hard ceiling. */
export function stepCount(sim: SimulationSpec): number {
  const steps = Math.ceil(sim.horizon / sim.dt - EPS);
  if (!Number.isFinite(steps) || steps > MAX_SIM_STEPS) throw new RenderError(`simulation exceeds ${String(MAX_SIM_STEPS)} steps`);
  return Math.max(steps, 1);
}

function assertFinite(state: Float64Array): void {
  for (const value of state) if (!Number.isFinite(value)) throw new RenderError("simulation diverged");
}

/** Keeps the observed state series plus time and the conserved checks, which are always exposed. */
function filterSeries(all: Record<string, Float64Array>, sim: SimulationSpec): Record<string, Float64Array> {
  if (!sim.observe) return all;
  const keep = new Set(sim.observe);
  return Object.fromEntries(Object.entries(all).filter(([name]) => keep.has(name) || name === "t" || isConservedName(name)));
}

/** O(steps * stateVars * exprCost) integrates the simulation with a fixed step; throws RenderError when unbounded or diverging. */
export function runSimulation(sim: SimulationSpec, params: Params): Trajectory {
  const steps = stepCount(sim);
  if (Object.keys(sim.state).length > MAX_SIM_STATE) throw new RenderError("simulation state too large");
  const compiled = compileSimulation(sim, params, mulberry32(sim.seed ?? 0));
  const advance = INTEGRATORS[sim.integrator];
  const { names } = compiled;
  const all: Record<string, Float64Array> = { t: new Float64Array(steps + 1) };
  for (const name of names) all[name] = new Float64Array(steps + 1);
  const tracks = compiled.conserved.map((check) => ({ check, series: new Float64Array(steps + 1) }));
  tracks.forEach((track, k) => {
    all[conservedName(k)] = track.series;
  });
  let state: Float64Array = Float64Array.from(names, (name) => sim.state[name] ?? 0);
  const record = (index: number, t: number): void => {
    assertFinite(state);
    (all["t"] as Float64Array)[index] = t;
    names.forEach((name, i) => {
      (all[name] as Float64Array)[index] = state[i] ?? 0;
    });
    for (const track of tracks) track.series[index] = track.check(state, t);
  };
  record(0, 0);
  for (let k = 1; k <= steps; k += 1) {
    state = advance(state, (k - 1) * sim.dt, sim.dt, compiled.derivs);
    record(k, k * sim.dt);
  }
  return { steps, series: filterSeries(all, sim) };
}
