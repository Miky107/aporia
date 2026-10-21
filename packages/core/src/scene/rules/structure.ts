import { tourSteps } from "../model-fields.js";
import { indexed, violation, type Rule } from "../violation.js";

/** O(P + pieces) What a tour step may focus: any primitive, or one piece of an assembly (the part the sentence names). */
export function focusableIds(spec: {
  readonly primitives: readonly { readonly id: string; readonly [key: string]: unknown }[];
}): Set<string> {
  const pieceIds = spec.primitives.flatMap((p) => {
    const pieces = p["type"] === "assembly" ? p["pieces"] : undefined;
    return Array.isArray(pieces)
      ? pieces.flatMap((q: unknown) =>
          typeof q === "object" && q !== null && typeof (q as { id?: unknown }).id === "string"
            ? [(q as { id: string }).id]
            : [],
        )
      : [];
  });
  return new Set([...spec.primitives.map((p) => p.id), ...pieceIds]);
}

export const tourFocusExists: Rule = {
  id: "tour-focus-exists",
  check(spec) {
    const ids = focusableIds(spec);
    return tourSteps(spec.tour).flatMap((step, i) =>
      step.focus.flatMap((target, j) =>
        ids.has(target.split(".", 1)[0] ?? target)
          ? []
          : [
              violation(
                "tour-focus-exists",
                `tour.steps[${String(i)}].focus[${String(j)}]`,
                `no primitive or assembly piece with id '${target}'`,
              ),
            ],
      ),
    );
  },
};

export const controlRangeOrdered: Rule = {
  id: "control-range-ordered",
  check(spec) {
    const ranges: { path: string; range: readonly number[] | undefined }[] = [
      { path: "control.range", range: spec.control?.range },
      ...(spec.interaction ?? []).map((it, i) => ({
        path: `interaction[${String(i)}].range`,
        range: it.range,
      })),
      ...Object.entries(spec.model.params ?? {}).map(([name, decl]) => ({
        path: `model.params.${name}.range`,
        range: typeof decl === "object" ? decl.range : undefined,
      })),
    ];
    return ranges.flatMap(({ path, range: [lo, hi] = [] }) =>
      lo !== undefined && hi !== undefined && lo >= hi
        ? [
            violation(
              "control-range-ordered",
              path,
              `range [${String(lo)}, ${String(hi)}] must have lo < hi`,
            ),
          ]
        : [],
    );
  },
};

/** Primitives that reference another primitive by id (`under`, `of` when it names a primitive). */
export const underReferencesPrimitive: Rule = {
  id: "under-references-primitive",
  check(spec) {
    const ids = new Set(spec.primitives.map((p) => p.id));
    return indexed(spec).flatMap(({ p, path }) =>
      typeof p["under"] === "string" && !ids.has(p["under"])
        ? [
            violation(
              "under-references-primitive",
              `${path}.under`,
              `no primitive with id '${p["under"]}'`,
            ),
          ]
        : [],
    );
  },
};
