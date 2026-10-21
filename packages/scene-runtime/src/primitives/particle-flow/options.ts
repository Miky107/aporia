import { asNumber, isFiniteNumber, oneOf, RenderError, type Props } from "../../props/read.js";
import { toneColor } from "../shared/tones.js";
import { FIELDS, type FieldKind } from "./flow.js";

/** Upper bound of the particle count; larger counts are rejected, never clamped. */
export const MAX_COUNT = 2000;
const DEFAULT_COUNT = 200;
const DEFAULT_STRENGTH = 1;
const TONES = ["accent", "tension", "muted"] as const;

export interface ParticleOptions {
  readonly count: number;
  readonly field: FieldKind;
  readonly strength: number;
  readonly seed: number;
  readonly fill: string;
}

/** The count is an integer from 1 to MAX_COUNT. An unresolved `$param` or an out-of-range value is a RenderError. */
export function countOf(props: Props): number {
  const value = props["count"] ?? DEFAULT_COUNT;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_COUNT) {
    throw new RenderError(`particle-flow count must be an integer from 1 to ${String(MAX_COUNT)}`);
  }
  return value;
}

export const fieldOf = (props: Props): FieldKind => oneOf(props["field"], FIELDS, "rotation");

function strengthOf(props: Props): number {
  const value = props["strength"] ?? DEFAULT_STRENGTH;
  if (!isFiniteNumber(value))
    throw new RenderError("particle-flow strength must be a finite number");
  return value;
}

/** Resolved options of one primitive; the seed is coerced to an unsigned 32-bit integer. */
export function optionsOf(props: Props): ParticleOptions {
  return {
    count: countOf(props),
    field: fieldOf(props),
    strength: strengthOf(props),
    seed: asNumber(props["seed"], 1) >>> 0,
    fill: toneColor(props["tone"], TONES, "accent"),
  };
}
