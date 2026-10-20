/** Time derivative (or next state, for `discrete`) of a state vector at time `t`. */
export type Derivs = (state: Float64Array, t: number) => Float64Array;

/** One fixed-step advance of the state: pure, returns a new vector. */
export type Stepper = (state: Float64Array, t: number, dt: number, derivs: Derivs) => Float64Array;

/** O(n) `base + scale * direction`, a fresh vector. */
export function axpy(base: Float64Array, scale: number, direction: Float64Array): Float64Array {
  const out = new Float64Array(base.length);
  for (let i = 0; i < base.length; i += 1) out[i] = (base[i] ?? 0) + scale * (direction[i] ?? 0);
  return out;
}

/** O(n) one classic fourth-order Runge-Kutta step. */
export function step(state: Float64Array, t: number, dt: number, derivs: Derivs): Float64Array {
  const k1 = derivs(state, t);
  const k2 = derivs(axpy(state, dt / 2, k1), t + dt / 2);
  const k3 = derivs(axpy(state, dt / 2, k2), t + dt / 2);
  const k4 = derivs(axpy(state, dt, k3), t + dt);
  const out = new Float64Array(state.length);
  for (let i = 0; i < state.length; i += 1) {
    const slope = ((k1[i] ?? 0) + 2 * (k2[i] ?? 0) + 2 * (k3[i] ?? 0) + (k4[i] ?? 0)) / 6;
    out[i] = (state[i] ?? 0) + dt * slope;
  }
  return out;
}
