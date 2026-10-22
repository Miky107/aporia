import { CATALOG_RULES } from "../catalog/index.js";
import {
  familyOf,
  calloutPieces,
  parse,
  referencedParams,
  RULES,
  type Rule,
  type SceneSpec,
  type Violation,
} from "@aporia/core";

import { MAX_REGIONS } from "../layout/regions.js";
import type { SpecExtensions } from "../spec-extensions.js";

/** Core rules the extension fields replace: one frame, params declared, bindings only on a drivable param. */
const REPLACED: ReadonlySet<string> = new Set([
  "one-frame",
  "params-declared",
  "binding-param-is-control",
]);

const MAX_DERIVED = 24;
/** As many setters as the figure may show controls (the catalog's `maxControls`). */
const MAX_SETS = CATALOG_RULES.rules.maxControls;
const MAX_CAPTURES = 1;
/** Marks moved by hand (`kind: drag`); they are not controls and do not count as setters. */
const MAX_DRAGS = 8;

const v = (rule: string, path: string, message: string): Violation => ({ rule, path, message });

const declaredParams = (spec: SceneSpec, ext: SpecExtensions): ReadonlySet<string> =>
  new Set([
    ...Object.keys(ext.params),
    ...Object.keys(spec.model.params ?? {}),
    ...Object.keys(ext.derived),
    ...ext.interaction.flatMap((i) =>
      [i.sets, i.setsY].filter((n): n is string => n !== undefined),
    ),
  ]);

/** Every expression source in the spec with its path (model, derived, simulation, expression-valued props). */
function expressionSources(
  spec: SceneSpec,
  ext: SpecExtensions,
): { path: string; source: string }[] {
  const fromProps = spec.primitives.flatMap((p, i) =>
    Object.entries(p).flatMap(([name, value]) =>
      typeof value === "string" &&
      (name === "of" || name === "value" || value.startsWith("$")) &&
      value !== "model"
        ? [{ path: `primitives[${String(i)}].${name}`, source: value }]
        : [],
    ),
  );
  const derived = Object.entries(ext.derived).map(([k, source]) => ({
    path: `model.derived.${k}`,
    source,
  }));
  const sim = Object.entries(ext.simulation?.step ?? {}).map(([k, source]) => ({
    path: `model.simulation.step.${k}`,
    source,
  }));
  const conserved = (ext.simulation?.conserved ?? []).map((source, k) => ({
    path: `model.simulation.conserved[${String(k)}]`,
    source,
  }));
  const model =
    spec.model.expr === undefined ? [] : [{ path: "model.expr", source: spec.model.expr }];
  return [...model, ...derived, ...sim, ...conserved, ...fromProps];
}

const PRIMITIVE_REF = /^[a-z][a-z0-9_-]*\.[A-Za-z_][\w.]*$/;

/** `$name` must be declared (model.params, ext params, interaction sets); derived refs are not expressions. */
const paramsDeclaredV2 = (ext: SpecExtensions): Rule => ({
  id: "params-declared-v2",
  check(spec) {
    const declared = declaredParams(spec, ext);
    return expressionSources(spec, ext).flatMap(({ path, source }): Violation[] => {
      if (PRIMITIVE_REF.test(source)) return [];
      const parsed = parse(source);
      if (!parsed.ok)
        return path.startsWith("primitives") ? [] : [v("expr-parses", path, parsed.error.message)];
      return referencedParams(parsed.value)
        .filter((n) => !declared.has(n))
        .map((n) => v("params-declared-v2", path, `$${n} is not declared`));
    });
  },
});

const bindingsV2 = (ext: SpecExtensions): Rule => ({
  id: "binding-param-declared",
  check: (spec) =>
    (spec.bindings ?? []).flatMap((b, i) =>
      declaredParams(spec, ext).has(b.param)
        ? []
        : [
            v(
              "binding-param-declared",
              `bindings[${String(i)}].param`,
              `'${b.param}' is not a declared param`,
            ),
          ],
    ),
});

const framesMatchRegions = (ext: SpecExtensions): Rule => ({
  id: "frames-match-regions",
  check(spec, { catalog }) {
    const types = new Map(spec.primitives.map((p) => [p.id, p.type] as const));
    // A region needs something that paints in its own box: a plot frame, or a structure (a table, an assembly, a tree)
    // that is its own frame. A region of marks alone would have no frame to place them in.
    const hasHome = (id: string): boolean => {
      const type = types.get(id);
      const family = type === undefined ? undefined : familyOf(catalog, type);
      return family === "frame" || family === "structure";
    };
    const frames = spec.primitives.filter((p) => familyOf(catalog, p.type) === "frame");
    const tooMany =
      frames.length > MAX_REGIONS
        ? [
            v(
              "frames-match-regions",
              "primitives",
              `${String(frames.length)} frames, at most ${String(MAX_REGIONS)}`,
            ),
          ]
        : [];
    const regions = ext.layout?.regions ?? [];
    const regionIds = new Set(regions.map((r) => r.id));
    const unlisted = regions.flatMap((r) =>
      r.primitives
        .filter((id) => !types.has(id))
        .map((id) =>
          v(
            "frames-match-regions",
            "layout.regions",
            `region '${r.id}' lists '${id}', which is not a primitive`,
          ),
        ),
    );
    const frameless = regions
      .filter((r) => !r.primitives.some(hasHome))
      .map((r) =>
        v("frames-match-regions", "layout.regions", `region '${r.id}' lists no frame or structure`),
      );
    const dangling = (ext.layout?.constraints ?? []).flatMap((c, k) =>
      [c.a, c.b]
        .filter((id) => !regionIds.has(id))
        .map((id) =>
          v("frames-match-regions", `layout.constraints[${String(k)}]`, `'${id}' is not a region`),
        ),
    );
    return [...tooMany, ...unlisted, ...frameless, ...dangling];
  },
});

const derivedLimit = (ext: SpecExtensions): Rule => ({
  id: "derived-limit",
  check: () => {
    const n = Object.keys(ext.derived).length;
    return n > MAX_DERIVED
      ? [
          v(
            "derived-limit",
            "model.derived",
            `${String(n)} derived values, at most ${String(MAX_DERIVED)}`,
          ),
        ]
      : [];
  },
});

const interactionLimits = (ext: SpecExtensions): Rule => ({
  id: "interaction-limits",
  check(spec) {
    const ids = new Set(
      spec.primitives.flatMap((p) => [
        p.id,
        ...calloutPieces(p, spec).map((piece) => `${p.id}.${piece}`),
      ]),
    );
    const count = (key: "sets" | "capture"): number =>
      ext.interaction.filter((i) => i.kind !== "drag" && i[key] !== undefined).length;
    const drags = ext.interaction.filter((i) => i.kind === "drag").length;
    const over = (n: number, max: number, what: string): Violation[] =>
      n > max
        ? [v("interaction-limits", "interaction", `${String(n)} ${what}, at most ${String(max)}`)]
        : [];
    const captures = ext.interaction.flatMap((i, k) =>
      i.capture !== undefined && !ids.has(i.capture)
        ? [
            v(
              "interaction-limits",
              `interaction[${String(k)}].capture`,
              `no primitive '${i.capture}'`,
            ),
          ]
        : [],
    );
    return [
      ...over(count("sets"), MAX_SETS, "interactions that set params"),
      ...over(count("capture"), MAX_CAPTURES, "capture interactions"),
      ...over(drags, MAX_DRAGS, "drag interactions"),
      ...captures,
    ];
  },
});

const simulationWellFormed = (ext: SpecExtensions): Rule => ({
  id: "simulation-well-formed",
  check() {
    const sim = ext.simulation;
    if (!sim) return [];
    const state = Object.keys(sim.state);
    const missing = state
      .filter((k) => !Object.hasOwn(sim.step, k))
      .map((k) => v("simulation-well-formed", "model.simulation.step", `no step for state '${k}'`));
    const extra = Object.keys(sim.step)
      .filter((k) => !state.includes(k))
      .map((k) => v("simulation-well-formed", "model.simulation.step", `step '${k}' has no state`));
    return [...missing, ...extra];
  },
});

const keepsCore = (rule: Rule): boolean => !REPLACED.has(rule.id);

/** Core `RULES` unless v2 fields are present; then the filtered core rules plus the v2 replacements. O(rules * spec). */
export function rulesFor(ext: SpecExtensions, extended: boolean): readonly Rule[] {
  if (!extended) return RULES;
  return [
    ...RULES.filter(keepsCore),
    framesMatchRegions(ext),
    derivedLimit(ext),
    paramsDeclaredV2(ext),
    bindingsV2(ext),
    interactionLimits(ext),
    simulationWellFormed(ext),
  ];
}
