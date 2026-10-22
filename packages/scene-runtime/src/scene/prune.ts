import type { SceneSpec } from "@aporia/core";
import type { SpecExtensions } from "../spec-extensions.js";

type Primitive = SceneSpec["primitives"][number];

const PARAM_REF = /\$([A-Za-z_]\w*)/g;
const DERIVED_REF = /^([a-z][a-z0-9_-]*)\.[A-Za-z_]\w*$/;

const readsLive = (text: string, live: ReadonlySet<string>): boolean =>
  [...text.matchAll(PARAM_REF)].some((m) => live.has(m[1] ?? ""));

/** O(1) Ids a primitive names in its string props (curves under an area, a highlight target, ...). */
const namedIds = (p: Primitive, ids: ReadonlySet<string>): string[] =>
  Object.entries(p).flatMap(([key, value]) =>
    key !== "id" && typeof value === "string" && ids.has(value) ? [value] : [],
  );

/**
 * O(P^2) Ids that change when a live param moves: primitives reading one, bound to one, or naming a changing primitive,
 * plus `model` when the model reads one and `sim` when there is a simulation. Fixpoint over at most a dozen primitives.
 */
function changingIds(
  spec: SceneSpec,
  ext: SpecExtensions,
  live: ReadonlySet<string>,
): ReadonlySet<string> {
  const ids = new Set(spec.primitives.map((p) => p.id));
  const bound = new Set(
    (spec.bindings ?? [])
      .filter((b) => live.has(b.param))
      .flatMap((b) => b.to.map((t) => t.split(".")[0] ?? "")),
  );
  const changing = new Set<string>(bound);
  if (readsLive(JSON.stringify([spec.model.expr ?? "", ext.derived]), live)) changing.add("model");
  if (ext.simulation !== undefined) changing.add("sim");
  const follows = (p: Primitive): boolean =>
    (Object.values(p).includes("model") && changing.has("model")) ||
    readsLive(JSON.stringify(p), live) ||
    namedIds(p, ids).some((id) => changing.has(id));
  for (let grew = true; grew;) {
    const next = spec.primitives.filter((p) => !changing.has(p.id) && follows(p));
    for (const p of next) changing.add(p.id);
    grew = next.length > 0;
  }
  return changing;
}

/** O(derived^2) The controlled params plus every derived value that follows one (`$name` reads either). */
function liveNames(ext: SpecExtensions, controlled: ReadonlySet<string>): ReadonlySet<string> {
  const live = new Set(controlled);
  for (let grew = true; grew;) {
    grew = false;
    for (const [name, expr] of Object.entries(ext.derived)) {
      if (
        !live.has(name) &&
        (readsLive(expr, live) || [...live].some((n) => new RegExp(`\\b${n}\\b`).test(expr)))
      ) {
        live.add(name);
        grew = true;
      }
    }
  }
  return live;
}

/** O(1) Whether a readout's value moves with the controls; an unknown reference counts as moving (kept). */
function readoutMoves(
  value: unknown,
  changing: ReadonlySet<string>,
  ids: ReadonlySet<string>,
  live: ReadonlySet<string>,
): boolean {
  if (typeof value !== "string") return false;
  const ref = DERIVED_REF.exec(value);
  if (!ref) return readsLive(value, live);
  const id = ref[1] ?? "";
  return changing.has(id) || (!ids.has(id) && id !== "model");
}

/**
 * O(1) A readout the author meant even though no control moves it: it names a quantity (`$k`, a constant of the
 * model), picks a text (`'cruise'`), or carries a unit or a format that says what it reads.
 */
const authored = (p: Primitive): boolean => {
  const fields = p as Record<string, unknown>;
  const value = fields["value"];
  return (
    (typeof value === "string" && (value.includes("$") || value.includes("'"))) ||
    typeof fields["unit"] === "string" ||
    typeof fields["format"] === "string"
  );
};

/**
 * O(P^2 + spec) Drops label-readouts whose bare value cannot change (`x = 0` beside a static curve). One that moves
 * with a control, that another part of the spec names by id, or that the author gave meaning (`authored`) is kept.
 */
export function pruneStaticReadouts(
  spec: SceneSpec,
  ext: SpecExtensions,
  controlled: ReadonlySet<string>,
): SceneSpec {
  const live = liveNames(ext, controlled);
  const ids = new Set(spec.primitives.map((p) => p.id));
  const changing = changingIds(spec, ext, live);
  const text =
    JSON.stringify({ ...spec, primitives: [] }) +
    JSON.stringify(spec.primitives.map((p) => ({ ...p, id: "" })));
  const named = (id: string): boolean => text.includes(`"${id}"`);
  const keep = (p: Primitive): boolean =>
    p.type !== "label-readout" ||
    named(p.id) ||
    changing.has(p.id) ||
    authored(p) ||
    readoutMoves((p as Record<string, unknown>)["value"], changing, ids, live);
  const primitives = spec.primitives.filter(keep);
  return primitives.length === spec.primitives.length ? spec : { ...spec, primitives };
}

const BARE_PARAM = /^\s*\$([A-Za-z_]\w*)\s*$/;

/**
 * O(1) A readout that only repeats a param a control sets: the control already shows that value, so it adds nothing.
 * One with a unit, a format or a chip reads the param in the figure's own terms (`48%`, `scene 3 of 6`) and stays.
 */
const echoes = (p: Primitive, controlled: ReadonlySet<string>): boolean => {
  const fields = p as Record<string, unknown>;
  const value = fields["value"];
  return (
    p.type === "label-readout" &&
    fields["unit"] === undefined &&
    fields["format"] === undefined &&
    fields["chip"] !== true &&
    typeof value === "string" &&
    controlled.has(BARE_PARAM.exec(value)?.[1] ?? "")
  );
};

/** O(bindings) Bindings without targets on dropped primitives; a binding left with no target goes too. */
function unbind(spec: SceneSpec, dropped: ReadonlySet<string>): SceneSpec["bindings"] {
  if (spec.bindings === undefined) return undefined;
  return spec.bindings
    .map((b) => ({ ...b, to: b.to.filter((t) => !dropped.has(t.split(".")[0] ?? "")) }))
    .filter((b) => b.to.length > 0);
}

const BARE_NAME = /^\s*\$?([A-Za-z_]\w*)\s*$/;

/** O(derived) The controlled params plus derived values that are only another name for one (`node: "$focus"`). */
function aliasesOf(ext: SpecExtensions, controlled: ReadonlySet<string>): ReadonlySet<string> {
  const names = new Set(controlled);
  for (const [name, expr] of Object.entries(ext.derived))
    if (controlled.has(BARE_NAME.exec(expr)?.[1] ?? "")) names.add(name);
  return names;
}

/**
 * O(P + bindings) Drops readouts whose value is a bare param a control sets, or a derived alias of one (`stage = 6`
 * beside the stepper that reads 6), with their bindings. One the question or tour names by id is kept.
 */
export function pruneEchoReadouts(
  spec: SceneSpec,
  ext: SpecExtensions,
  controlled: ReadonlySet<string>,
): SceneSpec {
  const text = JSON.stringify({ ...spec, primitives: [], bindings: [] });
  const echoed = aliasesOf(ext, controlled);
  const dropped = new Set(
    spec.primitives
      .filter((p) => echoes(p, echoed) && !text.includes(`"${p.id}"`))
      .map((p) => p.id),
  );
  if (dropped.size === 0) return spec;
  const bindings = unbind(spec, dropped);
  return {
    ...spec,
    primitives: spec.primitives.filter((p) => !dropped.has(p.id)),
    ...(bindings === undefined ? {} : { bindings }),
  };
}
