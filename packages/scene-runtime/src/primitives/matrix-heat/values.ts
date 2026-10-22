import { isFiniteNumber, RenderError, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

/** Largest side the matrix accepts; a larger matrix is refused, not cut. */
export const MAX_SIDE = 32;

/** Rows of finite numbers, all of one length. */
export type Matrix = readonly (readonly number[])[];

export interface Extent {
  readonly min: number;
  readonly max: number;
}

/** O(expr) One cell: a number, or an expression over `$params` and the model (`2 * $w`, `$w ^ 2`) evaluated now. */
function cellOf(cell: unknown, ctx: RenderCtx | undefined): number {
  const value = typeof cell === "string" && ctx !== undefined ? ctx.evalExpr(cell) : cell;
  if (!isFiniteNumber(value))
    throw new RenderError("matrix-heat value must be a finite number or an expression");
  return value;
}

/** O(cells) One row of `values`: non-empty, at most MAX_SIDE cells, each a finite number or an expression. */
function rowOf(row: unknown, ctx: RenderCtx | undefined): number[] {
  if (!Array.isArray(row) || row.length === 0)
    throw new RenderError("matrix-heat rows must be non-empty arrays");
  if (row.length > MAX_SIDE)
    throw new RenderError(`matrix-heat has at most ${String(MAX_SIDE)} columns`);
  return (row as unknown[]).map((cell) => cellOf(cell, ctx));
}

/**
 * O(cells) The rows of `props.values`, string cells evaluated with `ctx`. Throws on a non-finite cell, an empty or
 * ragged row, or a side above MAX_SIDE.
 */
export function matrixOf(props: Props, ctx?: RenderCtx): Matrix {
  const raw = props["values"] ?? [];
  if (!Array.isArray(raw)) throw new RenderError("matrix-heat values must be an array of rows");
  if (raw.length > MAX_SIDE)
    throw new RenderError(`matrix-heat has at most ${String(MAX_SIDE)} rows`);
  const rows = (raw as unknown[]).map((row) => rowOf(row, ctx));
  if (new Set(rows.map((row) => row.length)).size > 1)
    throw new RenderError("matrix-heat rows must all have the same length");
  return rows;
}

/** O(cells) The smallest and the largest value; both 0 for an empty matrix. */
export function extentOf(matrix: Matrix): Extent {
  const values = matrix.flat();
  if (values.length === 0) return { min: 0, max: 0 };
  return { min: Math.min(...values), max: Math.max(...values) };
}
