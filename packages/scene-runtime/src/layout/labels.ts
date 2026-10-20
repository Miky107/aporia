import { SpatialGrid, overlapArea } from "./spatial-grid.js";
import type { Box, LabelPlacement, LabelRequest } from "./types.js";

const PAD = 4;
const CELL = 64;

type Offset = (r: LabelRequest) => { x: number; y: number };

/** Candidate order: right, left, above, below, then the four diagonals. */
const CANDIDATES: readonly Offset[] = [
  (r) => ({ x: r.anchor.x + PAD, y: r.anchor.y - r.height / 2 }),
  (r) => ({ x: r.anchor.x - PAD - r.width, y: r.anchor.y - r.height / 2 }),
  (r) => ({ x: r.anchor.x - r.width / 2, y: r.anchor.y - PAD - r.height }),
  (r) => ({ x: r.anchor.x - r.width / 2, y: r.anchor.y + PAD }),
  (r) => ({ x: r.anchor.x + PAD, y: r.anchor.y - PAD - r.height }),
  (r) => ({ x: r.anchor.x - PAD - r.width, y: r.anchor.y - PAD - r.height }),
  (r) => ({ x: r.anchor.x + PAD, y: r.anchor.y + PAD }),
  (r) => ({ x: r.anchor.x - PAD - r.width, y: r.anchor.y + PAD }),
];

function clampAxis(value: number, size: number, start: number, extent: number): number {
  const max = start + Math.max(0, extent - size);
  return Math.round(Math.min(Math.max(value, start), max));
}

function candidateBox(r: LabelRequest, i: number, bounds: Box): Box {
  const o = (CANDIDATES[i] as Offset)(r);
  return {
    x: clampAxis(o.x, r.width, bounds.x, bounds.width),
    y: clampAxis(o.y, r.height, bounds.y, bounds.height),
    width: r.width,
    height: r.height,
  };
}

function overlapWith(grid: SpatialGrid, box: Box): number {
  let total = 0;
  for (const other of grid.query(box)) total += overlapArea(box, other);
  return total;
}

function placeOne(r: LabelRequest, grid: SpatialGrid, bounds: Box): LabelPlacement {
  let best = { candidate: 0, box: candidateBox(r, 0, bounds), cost: Infinity };
  for (let i = 0; i < CANDIDATES.length && best.cost > 0; i++) {
    const box = candidateBox(r, i, bounds);
    const cost = overlapWith(grid, box);
    if (cost < best.cost) best = { candidate: i, box, cost };
  }
  grid.insert(best.box);
  return { id: r.id, x: best.box.x, y: best.box.y, candidate: best.candidate, collides: best.cost > 0 };
}

function byPriorityThenId(a: LabelRequest, b: LabelRequest): number {
  const dp = (b.priority ?? 0) - (a.priority ?? 0);
  if (dp !== 0) return dp;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Greedy 8-candidate label placement around anchors, avoiding obstacles and earlier labels.
 * O(n) average (uniform grid hash, constant candidates per label) after an O(n log n) sort by (priority desc, id asc);
 * O(n^2) worst case if every box lands in one grid cell. Results are in processing order.
 */
export function placeLabels(labels: readonly LabelRequest[], obstacles: readonly Box[], bounds: Box): readonly LabelPlacement[] {
  const grid = new SpatialGrid(CELL);
  for (const o of obstacles) grid.insert(o);
  return [...labels].sort(byPriorityThenId).map((r) => placeOne(r, grid, bounds));
}
