import { isFiniteNumber, isRecord } from "../props/read.js";
import type { Sample, TableData } from "./types.js";

const numbers = (value: unknown): number[] | undefined =>
  Array.isArray(value) && value.every(isFiniteNumber) ? value : undefined;

/** Points of a dataset model: `data.x` + `data.y` arrays, or `data.rows` objects with numeric x and y. */
export function datasetPoints(data: Readonly<Record<string, unknown>> | undefined): readonly Sample[] | undefined {
  const xs = numbers(data?.["x"]);
  const ys = numbers(data?.["y"]);
  if (xs && ys) return xs.slice(0, ys.length).map((x, i) => ({ x, y: ys[i] ?? Number.NaN }));
  const rows = data?.["rows"];
  if (!Array.isArray(rows)) return undefined;
  const points = rows.filter(isRecord).filter((r) => isFiniteNumber(r["x"]) && isFiniteNumber(r["y"]));
  return points.map((r) => ({ x: r["x"] as number, y: r["y"] as number }));
}

export const pointsTable = (points: readonly Sample[]): TableData => ({
  columns: [
    { key: "x", label: "x" },
    { key: "y", label: "y" },
  ],
  rows: points.map(({ x, y }) => ({ x, y })),
});

/** Piecewise-linear interpolation through sorted points; NaN outside their span. */
export function interpolate(points: readonly Sample[]): (x: number) => number {
  const sorted = points.toSorted((a, b) => a.x - b.x);
  return (x) => {
    const i = sorted.findIndex((p) => p.x >= x);
    const right = sorted[i];
    const left = sorted[i - 1];
    if (right === undefined) return Number.NaN;
    if (right.x === x || left === undefined) return right.x === x ? right.y : Number.NaN;
    return left.y + ((right.y - left.y) * (x - left.x)) / (right.x - left.x);
  };
}
