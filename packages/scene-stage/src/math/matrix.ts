import type { MathGraphic, Bounds } from "../types.js";
export function matrixCell(id: string, row: number, column: number): string {
  if (
    !Number.isInteger(row) ||
    !Number.isInteger(column) ||
    row < 0 ||
    column < 0 ||
    row >= 40 ||
    column >= 40
  )
    throw new Error("invalid matrix cell");
  return `${id}.cell_${String(row)}_${String(column)}`;
}
export function matrixRow(id: string, row: number, columns: number): string[] {
  return indices(columns).map((column) => matrixCell(id, row, column));
}
export function matrixColumn(id: string, column: number, rows: number): string[] {
  return indices(rows).map((row) => matrixCell(id, row, column));
}
function indices(count: number): number[] {
  if (!Number.isInteger(count) || count < 1 || count > 40)
    throw new Error("invalid matrix dimensions");
  return Array.from({ length: count }, (_, i) => i);
}
export function cellBounds(graphic: MathGraphic, row: number, column: number): Bounds {
  const id = matrixCell("matrix", row, column).slice(7),
    box = graphic.partBounds[id];
  if (!box) throw new Error("unknown matrix cell");
  return box;
}
