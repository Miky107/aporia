import type { Sample } from "../../model/index.js";
import { round } from "../../vdom/index.js";

const LIMIT = 1e5;
const usable = (p: Sample): boolean => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.y) < LIMIT;

/** SVG path through pixel points; gaps (NaN or runaway values) start a new sub-path instead of a false line. */
export function linePath(points: readonly Sample[]): string {
  return points
    .map((p, i) => {
      if (!usable(p)) return "";
      const previous = points[i - 1];
      const command = previous && usable(previous) ? "L" : "M";
      return `${command}${String(round(p.x))} ${String(round(p.y))}`;
    })
    .filter((segment) => segment !== "")
    .join("");
}

export const closedPath = (points: readonly Sample[]): string => `${linePath(points)}Z`;
