import { indexed, violation, type Rule } from "../violation.js";

export const tourFocusExists: Rule = {
  id: "tour-focus-exists",
  check(spec) {
    const ids = new Set(spec.primitives.map((p) => p.id));
    return (spec.tour ?? []).flatMap((step, i) =>
      ids.has(step.focus) ? [] : [violation("tour-focus-exists", `tour[${String(i)}].focus`, `no primitive with id '${step.focus}'`)],
    );
  },
};

export const controlRangeOrdered: Rule = {
  id: "control-range-ordered",
  check(spec) {
    const ranges: { path: string; range: readonly number[] | undefined }[] = [
      { path: "control.range", range: spec.control?.range },
      ...(spec.interaction ?? []).map((it, i) => ({ path: `interaction[${String(i)}].range`, range: it.range })),
      ...Object.entries(spec.model.params ?? {}).map(([name, decl]) => ({
        path: `model.params.${name}.range`,
        range: typeof decl === "object" ? decl.range : undefined,
      })),
    ];
    return ranges.flatMap(({ path, range: [lo, hi] = [] }) =>
      lo !== undefined && hi !== undefined && lo >= hi
        ? [violation("control-range-ordered", path, `range [${String(lo)}, ${String(hi)}] must have lo < hi`)]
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
        ? [violation("under-references-primitive", `${path}.under`, `no primitive with id '${p["under"]}'`)]
        : [],
    );
  },
};
