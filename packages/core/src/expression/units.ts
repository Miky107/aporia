import { ExprError } from "./errors.js";

/** Exponent vector over BASE_UNITS (the dimensionless unit "1" is the zero vector). */
export type Dim = readonly number[];

/** Order matters: index in this list is the index in a Dim. Mirrors `units.base` minus "1". */
export const BASE_UNITS = ["m", "s", "kg", "A", "K", "mol", "cd", "rad"] as const;

export const DIMENSIONLESS: Dim = BASE_UNITS.map(() => 0);

export interface Unit { readonly dim: Dim; readonly scale: number }

const unitOf = (dim: Dim, scale = 1): Unit => ({ dim, scale });

const BASE_TABLE: Readonly<Record<string, Unit>> = {
  "1": unitOf(DIMENSIONLESS),
  ...Object.fromEntries(BASE_UNITS.map((name, i) => [name, unitOf(DIMENSIONLESS.map((_, j) => (i === j ? 1 : 0)))])),
};

/** Derived units as written in expression.yaml (`units.derived`); `scale` multiplies the definition. */
const DERIVED_TABLE: Readonly<Record<string, { readonly of: string; readonly scale: number }>> = {
  N: { of: "kg·m/s^2", scale: 1 },
  J: { of: "N·m", scale: 1 },
  W: { of: "J/s", scale: 1 },
  Hz: { of: "1/s", scale: 1 },
  V: { of: "W/A", scale: 1 },
  deg: { of: "rad", scale: 0.017453292519943295 },
  "%": { of: "1", scale: 0.01 },
};

export const dimEquals = (a: Dim, b: Dim): boolean => a.every((v, i) => v === b[i]);
export const dimIsDimensionless = (d: Dim): boolean => dimEquals(d, DIMENSIONLESS);
export const dimMul = (a: Dim, b: Dim): Dim => a.map((v, i) => v + (b[i] ?? 0));
export const dimDiv = (a: Dim, b: Dim): Dim => a.map((v, i) => v - (b[i] ?? 0));
export const dimPow = (a: Dim, k: number): Dim => a.map((v) => v * k);

const FACTOR = /^([a-zA-Z%]+|1)(?:\^(-?[0-9]+))?$/;

function lookupSymbol(name: string, depth: number): Unit {
  const base = BASE_TABLE[name];
  if (base) return base;
  const derived = DERIVED_TABLE[name];
  if (!derived || depth > 8) throw new ExprError("unknown_identifier", `unknown unit '${name}'`);
  const inner = parseUnitAt(derived.of, depth + 1);
  return unitOf(inner.dim, inner.scale * derived.scale);
}

function parseFactor(text: string, depth: number): Unit {
  const m = FACTOR.exec(text);
  if (!m) throw new ExprError("unknown_identifier", `malformed unit factor '${text}'`);
  const unit = lookupSymbol(m[1] ?? "", depth);
  const exp = m[2] === undefined ? 1 : Number(m[2]);
  return unitOf(dimPow(unit.dim, exp), unit.scale ** exp);
}

const combine = (a: Unit, b: Unit, sign: 1 | -1): Unit =>
  unitOf(sign === 1 ? dimMul(a.dim, b.dim) : dimDiv(a.dim, b.dim), a.scale * b.scale ** sign);

function parseProduct(text: string, sign: 1 | -1, depth: number): Unit {
  return text
    .split("·")
    .filter((p) => p.length > 0)
    .reduce((acc, part) => combine(acc, parseFactor(part, depth), sign), unitOf(DIMENSIONLESS));
}

function parseUnitAt(text: string, depth: number): Unit {
  const [numerator = "", ...denominators] = text.split("/");
  const top = numerator === "" ? unitOf(DIMENSIONLESS) : parseProduct(numerator, 1, depth);
  return denominators.reduce((acc, d) => combine(acc, parseProduct(d, 1, depth), -1), top);
}

/**
 * Parses a unit string such as `m/s`, `kg·m/s^2` or `deg`. Every factor after
 * the first `/` is a divisor. Throws unknown_identifier for unknown symbols.
 */
export function parseUnit(text: string): Unit {
  return parseUnitAt(text, 0);
}
