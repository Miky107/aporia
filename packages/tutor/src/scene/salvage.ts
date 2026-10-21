import { PRIMITIVES, SceneSpecSchema, type SceneSpec } from "@aporia/core/generated";
import { focusableIds, parse } from "@aporia/core";
import { coercePrimitiveProps } from "./coerce.js";

type Spec = SceneSpec;
type Primitive = Spec["primitives"][number];
type Check = Spec["model"]["checks"][number];

/** Instance keys every primitive may carry (mirrors core rules/props.ts INSTANCE_KEYS, which is not exported). */
const INSTANCE_KEYS = ["type", "id", "revealAfter"] as const;
/** Relation keys the frame and host rules read; never stripped here, the verifier judges them. */
const RELATION_KEYS = ["on", "under"] as const;
const SCENE_KEYS = new Set<string>(Object.keys(SceneSpecSchema.shape));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Keys a primitive of this type may carry, or undefined when the type is not in the catalog. */
function allowedKeys(type: string): ReadonlySet<string> | undefined {
  if (!Object.hasOwn(PRIMITIVES, type)) return undefined;
  const meta = PRIMITIVES[type as keyof typeof PRIMITIVES];
  return new Set<string>([...INSTANCE_KEYS, ...RELATION_KEYS, ...Object.keys(meta.props)]);
}

/** A primitive written with its keys under `props` is flattened; a top-level key wins over the same key in `props`. */
function flattenProps(p: Primitive): Primitive {
  const { props, ...rest } = p;
  return isRecord(props) ? { ...props, ...rest } : p;
}

/** Flattens `props`, drops keys the catalog does not declare for the primitive's type, coerces numeric strings. */
function cleanPrimitive(p: Primitive): Primitive {
  const flat = flattenProps(p);
  const allowed = allowedKeys(flat.type);
  if (!allowed) return flat;
  const kept = Object.fromEntries(Object.entries(flat).filter(([key]) => allowed.has(key)));
  return coercePrimitiveProps(flat.type, kept) as Primitive;
}

/** A check whose invariant does not parse is dropped; point and structural checks are left for the verifier. */
function wellFormed(check: Check): boolean {
  return check.invariant === undefined || parse(check.invariant).ok;
}

/**
 * Deterministic repair before verification: flattens `props`, drops unknown primitive keys, unknown top-level keys,
 * tour steps that focus no primitive, invariants that do not parse, and numeric strings in props that declare a
 * number. Never adds, renames or fills in content, and never removes every check to pass. Core stays strict.
 */
export function salvageSpec(spec: Spec): Spec {
  const primitives = spec.primitives.map(cleanPrimitive);
  const focusable = focusableIds({ primitives });
  const top = Object.fromEntries(Object.entries(spec).filter(([key]) => SCENE_KEYS.has(key)));
  return {
    ...top,
    primitives,
    model: { ...spec.model, checks: spec.model.checks.filter(wellFormed) },
    ...(spec.tour ? { tour: spec.tour.filter((step) => focusable.has(step.focus)) } : {}),
  } as Spec;
}
