// A self-laid-out structure (a graph, a tree, a timeline) does not fill every canvas: a short chain run left to right
// leaves the card half empty. After it paints, the stage shrinks to the drawing it holds, so the figure reads as one
// compact block. Plots, illustrations and engine figures keep their height (they fill the canvas by design).
import { isRecord, listAt } from "../../shared/read.js";

/** Primitives that lay themselves out and may leave room unused; a figure made only of these may shrink. */
const STRUCTURES: ReadonlySet<unknown> = new Set([
  "graph-nodes",
  "tree",
  "state-machine",
  "timeline",
  "argument-map",
  "table",
  "callouts",
]);
/** Native source panels may share a diagram's height budget without becoming shrinkable. */
const RECOVERABLE: ReadonlySet<unknown> = new Set([
  ...STRUCTURES,
  "code",
  "text-frame",
  "annotated-text",
  "highlight",
  "label-readout",
]);
/** Room kept around the drawing, and the least saving worth a second layout. */
const AIR = 24;
const WORTH = 48;
const MIN_HEIGHT = 200;

/** True when every primitive of the spec is a self-laid-out structure. O(primitives). */
export function shrinks(spec: unknown): boolean {
  const primitives = listAt(spec, "primitives");
  return primitives.length > 0 && primitives.every((p) => isRecord(p) && STRUCTURES.has(p["type"]));
}

/** A bounded taller layout can rescue native source/diagram compositions. O(primitives). */
export function recovers(spec: unknown): boolean {
  const primitives = listAt(spec, "primitives");
  return (
    primitives.length > 0 && primitives.every((p) => isRecord(p) && RECOVERABLE.has(p["type"]))
  );
}

/** The height to shrink to for a drawing `content` px tall in a stage `height` px tall; `height` when not worth it. O(1). */
export function fittedHeight(height: number, content: number): number {
  const fitted = Math.max(MIN_HEIGHT, Math.ceil(content + AIR));
  return fitted <= height - WORTH ? fitted : height;
}

/** The painted drawing's height in `host`, from its bounding box; undefined when it cannot be measured (no layout). */
export function drawnHeight(host: HTMLElement): number | undefined {
  const svg = host.querySelector("svg");
  if (!svg || typeof svg.getBBox !== "function") return undefined;
  try {
    const box = svg.getBBox();
    return box.height > 0 ? box.height : undefined;
  } catch {
    return undefined;
  }
}
