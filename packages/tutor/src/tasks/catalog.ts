import {
  PRIMITIVES,
  primitivesForInteraction,
  primitivesForRepresentation,
  type PrimitiveMeta,
  type PrimitiveType,
} from "@aporia/core/generated";
import { PRIMITIVE_RENDERERS } from "@aporia/scene-runtime";

type InteractionKind = Parameters<typeof primitivesForInteraction>[0];
type Schema = Readonly<Record<string, unknown>>;

/** Only what the runtime can draw: the composer must never emit a type without a renderer. Read at call time. */
const drawable = (t: PrimitiveType): boolean => t in PRIMITIVE_RENDERERS;

/** A primitive that is its own frame says so; any other names the frame(s) it sits in. */
const frameOf = (m: PrimitiveMeta): string =>
  m.frames.includes("self") ? "frames: self" : `frame ${m.frame}`;

const card = (m: PrimitiveMeta): string =>
  `- ${m.type} (${m.family}, ${frameOf(m)}): ${m.description}`;

/** Required keys of an object prop, each with its own placeholder. */
function objectSample(s: Schema): Record<string, unknown> {
  const props = (s.properties ?? {}) as Record<string, Schema>;
  const required = Array.isArray(s.required) ? (s.required as string[]) : [];
  return Object.fromEntries(
    required.filter((k) => k in props).map((k) => [k, sample(props[k] ?? {})]),
  );
}

/** One element for an array of objects, so its item shape shows; numbers get [0,1]; otherwise empty. */
function arraySample(items: Schema | undefined): unknown[] {
  if (items?.type === "number") return [0, 1];
  return items?.type === "object" ? [objectSample(items)] : [];
}

/** A placeholder for one prop: its default, its first enum value, or a typed stand-in. */
function sample(s: Schema): unknown {
  if (s.default !== undefined) return s.default;
  if (Array.isArray(s.enum)) return s.enum[0];
  const type: unknown = Array.isArray(s.type) ? (s.type as unknown[])[0] : s.type;
  if (type === "number" || type === "integer") return typeof s.minimum === "number" ? s.minimum : 1;
  if (type === "boolean") return false;
  if (type === "array") return arraySample(s.items as Schema | undefined);
  if (type === "object") return objectSample(s);
  return "…";
}

/** The flat object exactly as it sits in spec.primitives: id, type, the frame link, then prop fields at top level. */
function flatExample(m: PrimitiveMeta): string {
  const fields: Array<[string, unknown]> = [
    ["id", "…"],
    ["type", m.type],
  ];
  if ("on" in m.props) fields.push(["on", "<frameId>"]);
  for (const [key, schema] of Object.entries(m.props))
    if (key !== "on") fields.push([key, sample(schema)]);
  return JSON.stringify(Object.fromEntries(fields));
}

/** An array-of-objects prop whose items have optional fields: the required-only placeholder would hide them. */
function hidesNested(m: PrimitiveMeta): boolean {
  return Object.values(m.props).some((s) => {
    const items = (s as Schema).items as Schema | undefined;
    const keys = Object.keys(items?.properties ?? {});
    const required = Array.isArray(items?.required) ? items.required.length : 0;
    return items?.type === "object" && keys.length > required;
  });
}

/** The contract's own example where nested fields matter (pieces, joints, stages), else the flat placeholder. */
const exampleOf = (m: PrimitiveMeta): string =>
  m.example !== null && hidesNested(m)
    ? JSON.stringify({ id: "…", type: m.type, ...m.example })
    : flatExample(m);

/** Bindable props (written as <id>.<prop> in bindings) and derived refs (<id>.<derived>). */
function noteOf(m: PrimitiveMeta): string {
  const bind = m.bindable.length > 0 ? `bindable: ${m.bindable.join(", ")}` : "bindable: none";
  const refs = Object.keys(m.derived).map((d) => `<id>.${d}`);
  return refs.length > 0 ? `${bind} · derived refs: ${refs.join(", ")}` : bind;
}

let cardsMemo: string | undefined;

/**
 * One line per renderer-backed primitive: the catalog stays visible to the composer at a few hundred tokens. Built once:
 * the contract and the renderer registry are fixed for the process, and the same bytes keep the prefix cache warm.
 */
export function catalogCards(): string {
  cardsMemo ??= (Object.values(PRIMITIVES) as readonly PrimitiveMeta[])
    .filter((m) => drawable(m.type))
    .map(card)
    .join("\n");
  return cardsMemo;
}

const excerptMemo = new Map<string, string>();

/** The interaction's primitives that also suit the representation; the interaction's alone when none would remain. */
function excerptTypes(kind: string, representation: string | undefined): readonly PrimitiveType[] {
  const forKind = primitivesForInteraction(kind as InteractionKind).filter(drawable);
  if (representation === undefined) return forKind;
  const suits = new Set(primitivesForRepresentation(representation));
  const both = forKind.filter((t) => suits.has(t));
  return both.length > 0 ? both : forKind;
}

/**
 * Example plus bindable/derived note for each renderer-backed primitive that serves the interaction and suits the
 * representation (R-11 excerpt).
 */
export function catalogExcerpt(kind: string | undefined, representation?: string): string {
  if (kind === undefined) return "";
  const types = excerptTypes(kind, representation);
  // Keyed by the resolved primitives, not the raw inputs: the map stays as small as the set of distinct subsets.
  const key = types.join(",");
  const hit = excerptMemo.get(key);
  if (hit !== undefined) return hit;
  const text = types
    .map((t) => `${exampleOf(PRIMITIVES[t])}\n  ${noteOf(PRIMITIVES[t])}`)
    .join("\n");
  excerptMemo.set(key, text);
  return text;
}
