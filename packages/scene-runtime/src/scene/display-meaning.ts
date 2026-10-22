import type { VNode } from "../vdom/index.js";
import type { DisplayProblem } from "./display-types.js";
import type { Sweep } from "./sweep.js";

/** A series whose highest and lowest value differ by less than this (relative to its size) is a straight line. */
const FLAT = 1e-9;

/** What the primitives of a scene say about the series it plots. */
export interface Series {
  /** Ids of the curves. */
  readonly curves: readonly string[];
  /** True when something else is plotted (points, bars, areas), so a flat curve may be a reference line. */
  readonly hasData: boolean;
  /** Ids of the curves whose `of` never names `x`. */
  readonly withoutX?: readonly string[];
}

const isFlat = (spreads: readonly number[]): boolean =>
  spreads.length > 0 && spreads.every((s) => Math.abs(s) <= FLAT);

/**
 * O(curves) Curves that stay constant across their own axis at every probed value of every control, when nothing else
 * varies in the figure: a plot that shows no variation at all. A flat reference line beside a curve that varies is fine.
 */
function flatSeries(sweep: Sweep, series: Series): DisplayProblem[] {
  const flat = series.curves.filter((id) => isFlat(sweep.spreads[id] ?? []));
  const someVaries = series.hasData || flat.length < series.curves.length;
  if (someVaries) return [];
  return flat.map((id) => ({
    code: "flat_series",
    message: series.withoutX?.includes(id)
      ? `curve ${id}: its \`of\` never uses x, so it draws the same height everywhere; write it in terms of x, the quantity along the horizontal axis (e.g. "$a * x^2"), and let a $param only shift or reshape it`
      : `curve ${id} is a flat line across its axis; write it as a function of x, the quantity along the horizontal axis, so it varies, and let a $param only shift or reshape it`,
  }));
}

/** O(controls) Controls that change nothing painted over their whole range. */
const deadControls = (sweep: Sweep): DisplayProblem[] =>
  sweep.dead.map((param) => ({
    code: "dead_control",
    message: `moving the control $${param} changes nothing in the figure; make a part, an arrow, a value or a text depend on it, or remove it`,
  }));

/** O(controls) Controls that, dragged within their range, make the figure fall back to something plainer. */
const brokenControls = (sweep: Sweep): DisplayProblem[] =>
  sweep.broken.map(({ param, at }) => ({
    code: "degraded",
    message: `moving the control $${param} to ${String(at)} makes the figure fall back to a fallback drawing; narrow its range, or write what depends on it so it holds across the range`,
  }));

function cutTables(node: VNode, out: DisplayProblem[] = []): DisplayProblem[] {
  const cut = Number(node.attrs["data-rows-cut"]);
  if (node.attrs["data-primitive"] === "table" && cut > 0)
    out.push({
      code: "table_cut",
      message: `table ${String(node.attrs["data-id"])} loses its last ${String(cut)} rows to the space it has; give it fewer rows, or fewer views beside it`,
    });
  for (const child of node.children) if (typeof child !== "string") cutTables(child, out);
  return out;
}

/** O(nodes + curves + controls) Problems of meaning: a plot with nothing varying, a control that does nothing or breaks the figure, rows cut off. */
export function meaningProblems(tree: VNode, sweep: Sweep, series: Series): DisplayProblem[] {
  return [
    ...flatSeries(sweep, series),
    ...deadControls(sweep),
    ...brokenControls(sweep),
    ...cutTables(tree),
  ];
}
