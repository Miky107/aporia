import { ExprError } from "../errors.js";
import { MAX_ITERATIONS } from "../limits.js";
import { derivativeRule, integralRule, riemannRule, sumRule } from "./dim-rules.js";
import { binder, type FunctionTable } from "./types.js";

type Body = (v: number) => number;

/** Numeric methods from expression.yaml. */
export const SIMPSON_INTERVALS = 256;
export const DERIVATIVE_STEP = 1e-6;

const domain = (message: string): ExprError => new ExprError("domain", message);

function requireCount(n: number, what: string): number {
  if (!Number.isInteger(n) || n < 1 || n > MAX_ITERATIONS) {
    throw domain(`${what} needs an integer in [1, ${String(MAX_ITERATIONS)}]`);
  }
  return n;
}

/** Composite Simpson rule with a fixed even number of subintervals. */
export function simpson(f: Body, a: number, b: number): number {
  const n = SIMPSON_INTERVALS;
  const h = (b - a) / n;
  let acc = f(a) + f(b);
  for (let i = 1; i < n; i += 1) acc += f(a + i * h) * (i % 2 === 0 ? 2 : 4);
  return (acc * h) / 3;
}

export const centralDifference = (f: Body, at: number): number =>
  (f(at + DERIVATIVE_STEP) - f(at - DERIVATIVE_STEP)) / (2 * DERIVATIVE_STEP);

/** Sum of f at sample points `a + (i + offset) * dx` for i in [0, n). */
function riemann(f: Body, [a, b]: readonly [number, number], n: number, offset: number): number {
  const dx = (b - a) / requireCount(n, "riemann sum");
  let acc = 0;
  for (let i = 0; i < n; i += 1) acc += f(a + (i + offset) * dx);
  return acc * dx;
}

export function trapezoidRule(f: Body, a: number, b: number, n: number): number {
  const dx = (b - a) / requireCount(n, "trapezoid");
  let acc = (f(a) + f(b)) / 2;
  for (let i = 1; i < n; i += 1) acc += f(a + i * dx);
  return acc * dx;
}

function sumRange(f: Body, from: number, to: number): number {
  if (!Number.isInteger(from) || !Number.isInteger(to)) throw domain("sum bounds must be integers");
  if (to - from + 1 > MAX_ITERATIONS) throw domain(`sum range longer than ${String(MAX_ITERATIONS)}`);
  let acc = 0;
  for (let i = from; i <= to; i += 1) acc += f(i);
  return acc;
}

export const CALCULUS: FunctionTable = {
  sum: binder(4, (f, [from = 0, to = 0]) => sumRange(f, from, to), sumRule),
  integral: binder(4, (f, [a = 0, b = 0]) => simpson(f, a, b), integralRule),
  derivative: binder(3, (f, [at = 0]) => centralDifference(f, at), derivativeRule),
  riemann_left: binder(4, (f, [a = 0, b = 0, n = 0]) => riemann(f, [a, b], n, 0), riemannRule, true),
  riemann_right: binder(4, (f, [a = 0, b = 0, n = 0]) => riemann(f, [a, b], n, 1), riemannRule, true),
  riemann_mid: binder(4, (f, [a = 0, b = 0, n = 0]) => riemann(f, [a, b], n, 0.5), riemannRule, true),
  trapezoid: binder(4, (f, [a = 0, b = 0, n = 0]) => trapezoidRule(f, a, b, n), riemannRule, true),
};
