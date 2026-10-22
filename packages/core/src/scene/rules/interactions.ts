import type { SceneSpec } from "../../contracts.js";
import { calloutPieces } from "./callouts.js";
import { violation, type Rule, type Violation } from "../violation.js";

const primitiveIds = (spec: SceneSpec): ReadonlySet<string> =>
  new Set(
    spec.primitives.flatMap((p) => [
      p.id,
      ...calloutPieces(p, spec).map((piece) => `${p.id}.${piece}`),
    ]),
  );

type Interaction = NonNullable<SceneSpec["interaction"]>[number];

const refs = (it: Interaction): { field: string; id: string }[] => [
  ...(it.capture === undefined ? [] : [{ field: "capture", id: it.capture }]),
  ...(it.items ?? []).map((id) => ({ field: "items", id })),
];

const RESOLVES = "interaction-resolves-to-param";

/** `sets` names a declared param; `capture` and `items` name primitives or events of the figure. */
export const interactionResolvesToParam: Rule = {
  id: RESOLVES,
  check(spec) {
    const params = new Set(Object.keys(spec.model.params ?? {}));
    const ids = primitiveIds(spec);
    const eventIds = new Set(
      (spec.model.data?.events ?? []).flatMap((e) => (e.id === undefined ? [] : [e.id])),
    );
    return (spec.interaction ?? []).flatMap((it, i): Violation[] => {
      const path = `interaction[${String(i)}]`;
      const unresolved = (["sets", "setsY"] as const).filter(
        (f) => it[f] !== undefined && !params.has(it[f] ?? ""),
      );
      return [
        ...unresolved.map((f) =>
          violation(RESOLVES, `${path}.${f}`, `'${String(it[f])}' is not in model.params`),
        ),
        ...refs(it)
          .filter(({ id }) => !ids.has(id) && !eventIds.has(id))
          .map(({ field, id }) =>
            violation(RESOLVES, `${path}.${field}`, `no primitive or event with id '${id}'`),
          ),
      ];
    });
  },
};

const LAYOUT = "layout-regions-resolve";

/** Region primitives exist, appear in at most one region; constraints name known primitives. */
export const layoutRegionsResolve: Rule = {
  id: LAYOUT,
  check(spec) {
    const ids = primitiveIds(spec);
    const seen = new Set<string>();
    const regions = (spec.layout?.regions ?? []).flatMap((region, i) =>
      region.primitives.flatMap((id, j): Violation[] => {
        const path = `layout.regions[${String(i)}].primitives[${String(j)}]`;
        if (!ids.has(id)) return [violation(LAYOUT, path, `no primitive with id '${id}'`)];
        const duplicate = seen.has(id);
        seen.add(id);
        return duplicate
          ? [violation(LAYOUT, path, `'${id}' appears in more than one region`)]
          : [];
      }),
    );
    const constraints = (spec.layout?.constraints ?? []).flatMap((c, i) =>
      [c.a, c.b]
        .filter((id) => !ids.has(id))
        .map((id) =>
          violation(LAYOUT, `layout.constraints[${String(i)}]`, `no primitive with id '${id}'`),
        ),
    );
    return [...regions, ...constraints];
  },
};

/** Interaction ids are the runtime's dispatch keys (`interact(id, value)`), so they cannot repeat. */
export const interactionIdUnique: Rule = {
  id: "interaction-id-unique",
  check(spec) {
    const seen = new Set<string>();
    return (spec.interaction ?? []).flatMap((item, index) => {
      if (item.id === undefined) return [];
      const duplicate = seen.has(item.id);
      seen.add(item.id);
      return duplicate
        ? [
            violation(
              "interaction-id-unique",
              `interaction[${String(index)}].id`,
              `interaction id '${item.id}' is used more than once`,
            ),
          ]
        : [];
    });
  },
};
