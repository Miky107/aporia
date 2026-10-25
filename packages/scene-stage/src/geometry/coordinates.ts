import type { Point } from "../types.js";

export interface Coordinates {
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  readonly width: number;
  readonly height: number;
}
export function coordsToPoint(c: Coordinates, x: number, y: number): Point {
  return {
    x: ((x - c.domain[0]) / (c.domain[1] - c.domain[0])) * c.width,
    y: ((c.range[1] - y) / (c.range[1] - c.range[0])) * c.height,
  };
}
export function pointToCoords(c: Coordinates, p: Point): Point {
  return {
    x: c.domain[0] + (p.x / c.width) * (c.domain[1] - c.domain[0]),
    y: c.range[1] - (p.y / c.height) * (c.range[1] - c.range[0]),
  };
}
