import type { SimulationSpec } from "../spec-extensions.js";
import { axpy, step, type Derivs, type Stepper } from "./step.js";

/** O(n) explicit Euler step. */
export function euler(state: Float64Array, t: number, dt: number, derivs: Derivs): Float64Array {
  return axpy(state, dt, derivs(state, t));
}

/** O(n) fourth-order Runge-Kutta step. */
export const rk4: Stepper = step;

/** O(n) discrete map: `derivs` already returns the next state. */
export function discrete(state: Float64Array, t: number, _dt: number, derivs: Derivs): Float64Array {
  return Float64Array.from(derivs(state, t));
}

export const INTEGRATORS: Readonly<Record<SimulationSpec["integrator"], Stepper>> = { rk4, euler, discrete };
