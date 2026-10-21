import { PRIMITIVES } from "@aporia/core/generated";

/** Decimal literal written as text, e.g. "2", "-0.5", ".25", "1e-3". Never a `$param`, never a word. */
const NUMERIC_TEXT = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** The JSON-schema fragments a primitive prop declares (the subset the catalog uses). */
interface PropShape {
  readonly type?: string | readonly string[];
  readonly items?: PropShape;
  readonly properties?: Readonly<Record<string, PropShape>>;
  readonly additionalProperties?: PropShape;
  readonly enum?: readonly unknown[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A prop accepts numbers when its declared type is `number`, `integer`, or a union containing one. */
function acceptsNumber(shape: PropShape): boolean {
  const types = typeof shape.type === "string" ? [shape.type] : (shape.type ?? []);
  return shape.enum === undefined && types.some((t) => t === "number" || t === "integer");
}

/** Coerces each named or additional member of an object against its declared sub-shape. */
function coerceMembers(value: Record<string, unknown>, shape: PropShape): Record<string, unknown> {
  const named = shape.properties ?? {};
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      const sub = Object.hasOwn(named, key) ? named[key] : shape.additionalProperties;
      return [key, sub === undefined ? item : coerceValue(item, sub)];
    }),
  );
}

/**
 * Converts a numeric string to a number where the declared prop accepts a number. Array items and object members are
 * visited by their declared shape; a `$param` reference or a non-numeric string is returned unchanged, and so is any
 * value whose declared type has no number in it (strictness for those stays in core).
 */
export function coerceValue(value: unknown, shape: PropShape): unknown {
  if (typeof value === "string" && acceptsNumber(shape) && NUMERIC_TEXT.test(value.trim())) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  }
  if (Array.isArray(value) && shape.items !== undefined) {
    return value.map((item) => coerceValue(item, shape.items as PropShape));
  }
  if (
    isRecord(value) &&
    (shape.properties !== undefined || shape.additionalProperties !== undefined)
  ) {
    return coerceMembers(value, shape);
  }
  return value;
}

/** Coerces the declared props of one primitive, by type name. Unknown types and keys pass through untouched. */
export function coercePrimitiveProps(
  type: string,
  props: Record<string, unknown>,
): Record<string, unknown> {
  if (!Object.hasOwn(PRIMITIVES, type)) return props;
  const declared = PRIMITIVES[type as keyof typeof PRIMITIVES].props as Readonly<
    Record<string, PropShape>
  >;
  return Object.fromEntries(
    Object.entries(props).map(([key, value]) => [
      key,
      Object.hasOwn(declared, key) ? coerceValue(value, declared[key] as PropShape) : value,
    ]),
  );
}
