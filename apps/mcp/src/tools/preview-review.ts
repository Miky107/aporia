/** Primitive families that can display content without encoding a spatial relationship. */
const TEXTUAL = new Set([
  "code",
  "annotated-text",
  "text-frame",
  "table",
  "label-readout",
  "callouts",
  "highlight",
  "prediction-overlay",
]);

const textual = (p: unknown): boolean =>
  p !== null &&
  typeof p === "object" &&
  "type" in p &&
  typeof p.type === "string" &&
  TEXTUAL.has(p.type);

/** O(primitives) Structural feedback at inspection time; never an aesthetic verdict. */
export function compositionNotice(spec: unknown): string | undefined {
  if (
    spec === null ||
    typeof spec !== "object" ||
    !("primitives" in spec) ||
    !Array.isArray(spec.primitives)
  )
    return undefined;
  const primitives: unknown[] = spec.primitives;
  if (primitives.length === 0 || !primitives.every(textual)) return undefined;
  return (
    "Composition check: this draft contains only text, source, readouts or tables. " +
    "Keep it when that source or dataset is itself the object being inspected. " +
    "If the explanation is about magnitude, geometry, connections or change, " +
    "those relationships still need visible marks; formatting prose as code does not show them. " +
    "A finished classification shows what was concluded, not how an analysis obtained it. " +
    "For that question, link the input facts, deduction and changed facts rather than adding more result rows. " +
    "Use aporia_guide figures to choose the representation and inspect the revised draft. " +
    "This structural notice neither rejects legitimate source analysis nor certifies visual quality."
  );
}

/** Draft primitive count at which to suggest checking for crowding. */
export const SEGMENT_LIMIT = 10;

/** O(1) Draft-level prompt to inspect the rendered view, not a count of visible marks. */
export function segmentingNotice(spec: unknown): string | undefined {
  if (spec === null || typeof spec !== "object" || !("primitives" in spec)) return undefined;
  const { primitives } = spec;
  if (!Array.isArray(primitives) || primitives.length <= SEGMENT_LIMIT) return undefined;
  return (
    `Segmenting check: ${String(primitives.length)} primitives in the draft. ` +
    "If the rendered view shows several steps at once, stage them or split the view so each step appears on its own; " +
    "drop any mark the inference does not need. Keep them together only when the person must compare them at once."
  );
}
