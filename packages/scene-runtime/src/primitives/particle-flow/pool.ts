import type { Pair } from "../../props/read.js";
import { flowX, flowY, type FieldKind } from "./flow.js";

/** Struct-of-arrays state: four typed arrays allocated once per render, so the state loops allocate no objects. */
export interface Pool {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
}

export function makePool(count: number): Pool {
  return {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    vx: new Float32Array(count),
    vy: new Float32Array(count),
  };
}

/** mulberry32: a small 32-bit PRNG. The same seed always yields the same sequence of floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeds every position uniformly inside the model domain; the PRNG draws x, then y, for each particle in index order. */
export function seedPositions(pool: Pool, seed: number, xs: Pair, ys: Pair): void {
  const next = mulberry32(seed);
  const [x0, x1] = xs;
  const [y0, y1] = ys;
  for (let i = 0; i < pool.count; i++) {
    pool.x[i] = x0 + next() * (x1 - x0);
    pool.y[i] = y0 + next() * (y1 - y0);
  }
}

/** Velocity of every particle: the field evaluated at its seeded position. */
export function fillVelocities(pool: Pool, kind: FieldKind, strength: number): void {
  for (let i = 0; i < pool.count; i++) {
    const x = pool.x[i] ?? 0;
    const y = pool.y[i] ?? 0;
    pool.vx[i] = flowX(kind, y, strength);
    pool.vy[i] = flowY(kind, x, strength);
  }
}
