import type { Box } from "./types.js";

/** Uniform grid hash over boxes: insert and query touch only the cells a box covers. */
export class SpatialGrid {
  private readonly cells = new Map<number, number[]>();
  private readonly boxes: Box[] = [];

  constructor(private readonly cellSize: number) {}

  /** O(k) where k is the number of cells the box covers (constant for boxes near the cell size). */
  insert(box: Box): void {
    const index = this.boxes.push(box) - 1;
    for (const key of this.keysOf(box)) {
      const bucket = this.cells.get(key);
      if (bucket) bucket.push(index);
      else this.cells.set(key, [index]);
    }
  }

  /** O(k + m) average (m = boxes in the touched cells); O(n) worst case when everything shares a cell. */
  query(box: Box): readonly Box[] {
    const seen = new Set<number>();
    for (const key of this.keysOf(box)) for (const i of this.cells.get(key) ?? []) seen.add(i);
    const out: Box[] = [];
    for (const i of seen) {
      const found = this.boxes[i];
      if (found) out.push(found);
    }
    return out;
  }

  private keysOf(box: Box): number[] {
    const x0 = Math.floor(box.x / this.cellSize);
    const x1 = Math.floor((box.x + box.width) / this.cellSize);
    const y0 = Math.floor(box.y / this.cellSize);
    const y1 = Math.floor((box.y + box.height) / this.cellSize);
    const keys: number[] = [];
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) keys.push(cx * 1_000_003 + cy);
    return keys;
  }
}

/** O(1) overlap area of two boxes (0 when they only touch). */
export function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}
