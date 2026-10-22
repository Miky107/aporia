// Markdown lines that describe primitives for the assistant, generated from the catalog meta (never hand-written): each
// prop with the shape of its items (`nodes: [{id, label?}]`), and the catalog's own minimal example.
import type { PrimitiveType } from "@aporia/core/generated";
import { primitiveEntry, type PrimitiveEntry } from "../scenes/registry.js";
import { shapeOf } from "../scenes/prop-shape.js";
import { minimalPrimitive } from "../scenes/shape-hints.js";

const MAX_PROPS = 14;

const propsLine = (entry: PrimitiveEntry): string => {
  const shown = entry.props
    .slice(0, MAX_PROPS)
    .map((name) => `${name}: ${shapeOf(entry.meta.props[name])}`);
  const rest = entry.props.length - shown.length;
  return [...shown, ...(rest > 0 ? [`… +${String(rest)}`] : [])].join("; ");
};

/** Frames that need no `on`: the primitive draws its own, or sits on whatever is there. */
const FREE_FRAMES: ReadonlySet<string> = new Set(["self", "any"]);

const frameLine = (entry: PrimitiveEntry): string[] =>
  FREE_FRAMES.has(entry.meta.frame)
    ? []
    : [`  Drawn on: ${entry.meta.frames.join(" or ")} (on: "<its id>")`];

const exampleLine = (type: PrimitiveType): string[] => {
  const example = minimalPrimitive(type);
  return example === undefined ? [] : [`  Minimal: ${example}`];
};

/** A few lines per primitive: type, engine, layer, family and description; its props with their shapes; its frame; a minimal instance. Unknown types are skipped. */
export function cheatSheet(types: readonly PrimitiveType[]): string[] {
  return types.flatMap((type) => {
    const entry = primitiveEntry(type);
    if (entry === undefined) return [];
    return [
      `- \`${entry.type}\` (${entry.engine}, layer ${String(entry.layer)}, ${entry.family}): ${entry.description}`,
      `  Props: type, id; ${propsLine(entry)}`,
      ...frameLine(entry),
      ...exampleLine(type),
    ];
  });
}
