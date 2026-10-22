// Fills the boilerplate a SceneSpec needs before validation, so a figure without math can be written as just its
// primitives: version "2", a neutral model (kind custom, domain [0, 1], no checks), `model.checks` [], a custom model's
// domain [0, 1], primitive ids, a slider's range and step from the param it sets, and a table row's provenance word in
// the contract's spelling (provenance.ts). A version "1" that uses v2 fields is
// written "2": v2 is a superset of v1, so this is always valid. Otherwise nothing given is changed; the result is stored.

import { withProvenance } from "./provenance.js";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The model a figure without math gets: it passes the validator and draws nothing by itself. */
export const neutralModel = (): Json => ({ kind: "custom", domain: [0, 1], checks: [] });

/**
 * A given model with its kind and checks filled (function when it has an expression, custom otherwise), and a custom
 * model's domain [0, 1] when it has none: nothing reads it but the fallback table, which needs one.
 */
function modelOf(model: unknown): unknown {
  if (model === undefined) return neutralModel();
  if (!isObject(model)) return model;
  const kind = model["kind"] ?? (typeof model["expr"] === "string" ? "function" : "custom");
  const domain = kind === "custom" && model["domain"] === undefined ? { domain: [0, 1] } : {};
  return { ...model, kind, ...domain, checks: model["checks"] ?? [] };
}

/** Top-level fields that exist only in v2, and v2 fields of the model. */
const V2_FIELDS = ["interaction", "layout", "claims", "citations"] as const;
const V2_MODEL_FIELDS = ["derived", "simulation"] as const;

/** Whether a spec uses anything v2 adds: a v2 field, or a param declared with an `init` (a control's param). */
function usesV2(spec: Json): boolean {
  const model = isObject(spec["model"]) ? spec["model"] : {};
  const params = isObject(model["params"]) ? Object.values(model["params"]) : [];
  return (
    V2_FIELDS.some((key) => spec[key] !== undefined) ||
    V2_MODEL_FIELDS.some((key) => model[key] !== undefined) ||
    params.some(isObject)
  );
}

/** The version to store: "2" when absent, and when a "1" uses v2 fields (v2 accepts every v1 spec); else as given. */
const versionOf = (spec: Json): unknown =>
  spec["version"] === undefined || (spec["version"] === "1" && usesV2(spec))
    ? "2"
    : spec["version"];

/** An id no other primitive uses: p1, p2… */
function freeId(taken: ReadonlySet<string>, index: number): string {
  const candidates = Array.from({ length: taken.size + 1 }, (_, i) => `p${String(index + 1 + i)}`);
  return candidates.find((id) => !taken.has(id)) ?? `p${String(index + 1)}`;
}

/** Primitives with an id each; the ids given are kept. */
function primitivesOf(primitives: unknown): unknown {
  if (!Array.isArray(primitives)) return primitives;
  const taken = new Set(
    primitives.flatMap((p) => (isObject(p) && typeof p["id"] === "string" ? [p["id"]] : [])),
  );
  return primitives.map((given: unknown, index) => {
    const p = withProvenance(given);
    if (!isObject(p) || p["id"] !== undefined) return p;
    const id = freeId(taken, index);
    taken.add(id);
    return { ...p, id };
  });
}

/** The declaration of a param in a model, when it is one (an object). */
const declOf = (model: unknown, name: unknown): Json | undefined => {
  const params = isObject(model) ? model["params"] : undefined;
  const decl = isObject(params) && typeof name === "string" ? params[name] : undefined;
  return isObject(decl) ? decl : undefined;
};

/** A slider or stepper without range or step takes them from the param it sets. */
function interactionOf(interaction: unknown, model: unknown): unknown {
  if (!Array.isArray(interaction)) return interaction;
  return interaction.map((item: unknown) => {
    if (!isObject(item)) return item;
    const decl = declOf(model, item["sets"]);
    if (decl === undefined) return item;
    return {
      ...item,
      ...(item["range"] === undefined && decl["range"] !== undefined
        ? { range: decl["range"] }
        : {}),
      ...(item["step"] === undefined && decl["step"] !== undefined ? { step: decl["step"] } : {}),
    };
  });
}

/** The spec with its boilerplate filled; anything that is not an object comes back as it is. O(size of spec). */
export function normalizeSpec(spec: unknown): unknown {
  if (!isObject(spec)) return spec;
  const model = modelOf(spec["model"]);
  return {
    ...spec,
    version: versionOf(spec),
    model,
    primitives: primitivesOf(spec["primitives"]),
    ...(spec["interaction"] === undefined
      ? {}
      : { interaction: interactionOf(spec["interaction"], model) }),
  };
}
