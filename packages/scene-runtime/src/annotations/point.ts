import type { Sample } from "../model/types.js";
import { isFiniteNumber, RenderError } from "../props/read.js";

const isPoint = (value: unknown): value is [number, number] => Array.isArray(value) && value.length === 2 && value.every(isFiniteNumber);

/** A contract point `[x, y]` in model coordinates; anything else is a render error, so the scene degrades. */
export function pointOf(value: unknown): Sample {
  if (!isPoint(value)) throw new RenderError("annotation point must be [x, y] of finite numbers");
  return { x: value[0], y: value[1] };
}
