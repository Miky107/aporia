// The "minimal valid shape" lines appended to a refused spec: the catalog's own example of each primitive type involved,
// and the top-level shape when the problem is outside the primitives. Generated from the catalog, so it cannot drift.
import { primitiveEntry } from "./registry.js";

/** An example longer than this is left out of a hint; the guide has it. */
const MAX_EXAMPLE = 320;
const MAX_TYPES = 4;

/** The top-level shape of a SceneSpec, for problems that are not inside a primitive. */
export const SPEC_SHAPE =
  "spec: {primitives: [{type, id, ...props}], model?: {params?, derived?, checks?}, interaction?: [{kind, label, sets}], " +
  "question?: {text, expects: {kind}, probe?}} (version and model are filled when absent)";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** The catalog's example of a primitive type as compact JSON, or undefined when there is none or it is too long. */
export function minimalPrimitive(type: string): string | undefined {
  const example = primitiveEntry(type)?.example;
  if (example === null || example === undefined) return undefined;
  const text = JSON.stringify(example);
  return text.length > MAX_EXAMPLE ? undefined : text;
}

const typeAt = (spec: unknown, index: number): string | undefined => {
  const primitives = isObject(spec) ? spec["primitives"] : undefined;
  const primitive: unknown = Array.isArray(primitives) ? primitives[index] : undefined;
  return isObject(primitive) && typeof primitive["type"] === "string"
    ? primitive["type"]
    : undefined;
};

const PRIMITIVE_PATH = /^primitives\[(\d+)\]/;

/** The primitive types the problem paths point into; every type in the spec when none does. */
function typesInvolved(spec: unknown, paths: readonly (string | undefined)[]): string[] {
  const pointed = paths.flatMap((path) => {
    const index = PRIMITIVE_PATH.exec(path ?? "")?.[1];
    const type = index === undefined ? undefined : typeAt(spec, Number(index));
    return type === undefined ? [] : [type];
  });
  const primitives = isObject(spec) ? spec["primitives"] : undefined;
  const all = Array.isArray(primitives)
    ? primitives.map((_, i) => typeAt(spec, i)).filter((t): t is string => t !== undefined)
    : [];
  return [...new Set(pointed.length > 0 ? pointed : all)].slice(0, MAX_TYPES);
}

/** Hint lines for a refused spec: the spec's shape when a problem is outside the primitives, then one example per type. */
export function shapeHints(spec: unknown, paths: readonly (string | undefined)[]): string[] {
  const outside = paths.some((path) => !PRIMITIVE_PATH.test(path ?? ""));
  const examples = typesInvolved(spec, paths).flatMap((type) => {
    const example = minimalPrimitive(type);
    return example === undefined ? [] : [`- ${type}: ${example}`];
  });
  const lines = [...(outside ? [`- ${SPEC_SHAPE}`] : []), ...examples];
  return lines.length === 0 ? [] : ["Minimal valid shape:", ...lines];
}
