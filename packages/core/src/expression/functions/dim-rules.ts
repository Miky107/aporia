import { ExprError } from "../errors.js";
import { DIMENSIONLESS, dimDiv, dimEquals, dimIsDimensionless, dimMul, dimPow, type Dim } from "../units.js";
import type { DimRule } from "./types.js";

const RAD: Dim = DIMENSIONLESS.map((_, i) => (i === DIMENSIONLESS.length - 1 ? 1 : 0));

const mismatch = (message: string): ExprError => new ExprError("unit_mismatch", message);

const at = (dims: readonly Dim[], i: number): Dim => dims[i] ?? DIMENSIONLESS;

function requireSame(dims: readonly Dim[], what: string): Dim {
  const first = at(dims, 0);
  if (!dims.every((d) => dimEquals(d, first))) throw mismatch(`${what} needs arguments of the same unit`);
  return first;
}

/** All arguments dimensionless, result dimensionless. */
export const dimensionless: DimRule = (dims) => {
  if (!dims.every(dimIsDimensionless)) throw mismatch("argument must be dimensionless");
  return DIMENSIONLESS;
};

/** Arguments are angles (rad) or dimensionless; result dimensionless. */
export const angleToNumber: DimRule = (dims) => {
  if (!dims.every((d) => dimIsDimensionless(d) || dimEquals(d, RAD))) throw mismatch("argument must be an angle");
  return DIMENSIONLESS;
};

/** Dimensionless arguments, result in radians. */
export const numberToAngle: DimRule = (dims) => {
  dimensionless(dims);
  return RAD;
};

/** Arguments with equal units, result is an angle. */
export const sameToAngle: DimRule = (dims) => {
  requireSame(dims, "angle");
  return RAD;
};

/** Arguments with equal units, result keeps that unit. */
export const sameDim: DimRule = (dims) => requireSame(dims, "function");

/** Arguments with equal units, dimensionless result. */
export const sameToNumber: DimRule = (dims) => {
  requireSame(dims, "function");
  return DIMENSIONLESS;
};

/** Any single argument, dimensionless result. */
export const anyToNumber: DimRule = () => DIMENSIONLESS;

export const sqrtRule: DimRule = (dims) => {
  const d = at(dims, 0);
  if (d.some((e) => e % 2 !== 0)) throw mismatch("sqrt needs an even unit exponent");
  return dimPow(d, 0.5);
};

/** `pow(x, n)`: only a dimensionless base is accepted; use `^` with a literal exponent otherwise. */
export const powRule: DimRule = (dims) => {
  if (!dims.every(dimIsDimensionless)) throw mismatch("pow needs dimensionless arguments; use ^ with a literal exponent");
  return DIMENSIONLESS;
};

/** lerp(a, b, t): a and b share a unit, t is dimensionless. */
export const lerpRule: DimRule = (dims) => {
  if (!dimIsDimensionless(at(dims, 2))) throw mismatch("lerp parameter t must be dimensionless");
  return requireSame(dims.slice(0, 2), "lerp");
};

/** clamp(x, lo, hi): all share a unit. */
export const clampRule: DimRule = sameDim;

export const productRule: DimRule = (dims) => dimMul(at(dims, 0), at(dims, 1));

/** sum(body, ..., from, to): from and to dimensionless integers. */
export const sumRule: DimRule = (dims) => {
  dimensionless(dims.slice(1));
  return at(dims, 0);
};

/** integral/riemann/trapezoid: body * unit of the lower bound; the remaining numeric args are consistent. */
export const integralRule: DimRule = (dims) => {
  const [body, lo, hi] = [at(dims, 0), at(dims, 1), at(dims, 2)];
  if (!dimEquals(lo, hi)) throw mismatch("integration bounds need the same unit");
  return dimMul(body, lo);
};

/** riemann/trapezoid: bounds share a unit, n is dimensionless. */
export const riemannRule: DimRule = (dims) => {
  if (!dimIsDimensionless(at(dims, 3))) throw mismatch("subdivision count must be dimensionless");
  return integralRule(dims);
};

export const derivativeRule: DimRule = (dims) => dimDiv(at(dims, 0), at(dims, 1));

/** normal_pdf(x, mu, sigma): x, mu, sigma share a unit; density has the inverse unit. */
export const densityRule: DimRule = (dims) => dimDiv(DIMENSIONLESS, requireSame(dims, "normal_pdf"));
