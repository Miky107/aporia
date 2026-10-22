// Scene registry: every primitive the catalog defines, keyed by type, for O(1) lookup. Derived from @aporia/core at load time.
import {
  PRIMITIVES,
  type PrimitiveFamily,
  type PrimitiveMeta,
  type PrimitiveTag,
  type PrimitiveType,
} from "@aporia/core/generated";

/** The engine that draws a primitive: the SVG runtime, the articulated illustration, three.js, or the sandbox. */
export type Engine = "svg" | "illustration" | "3d" | "sandbox";

/** docs/SCENES.md §6: layer 1 is 2D and 3D, layer 2 the articulated illustration, layer 3 the sandbox. */
export type Layer = 1 | 2 | 3;

export interface PrimitiveEntry {
  readonly type: PrimitiveType;
  readonly family: PrimitiveFamily;
  readonly engine: Engine;
  readonly layer: Layer;
  readonly tags: readonly PrimitiveTag[];
  readonly props: readonly string[];
  readonly description: string;
  readonly example: Readonly<Record<string, unknown>> | null;
  readonly meta: PrimitiveMeta;
}

const ENGINE_OF: Partial<Record<PrimitiveType, Engine>> = {
  illustration: "illustration",
  sandbox: "sandbox",
  space3d: "3d",
};
const LAYER_OF: Record<Engine, Layer> = { svg: 1, "3d": 1, illustration: 2, sandbox: 3 };

/** The engine a primitive type runs on. */
export const engineOf = (type: PrimitiveType): Engine => ENGINE_OF[type] ?? "svg";

const toEntry = (meta: PrimitiveMeta): PrimitiveEntry => {
  const engine = engineOf(meta.type);
  return {
    type: meta.type,
    family: meta.family,
    engine,
    layer: LAYER_OF[engine],
    tags: meta.tags,
    props: Object.keys(meta.props),
    description: meta.description,
    example: meta.example,
    meta,
  };
};

const REGISTRY: ReadonlyMap<string, PrimitiveEntry> = new Map(
  Object.values(PRIMITIVES).map((meta): [PrimitiveType, PrimitiveEntry] => [
    meta.type,
    toEntry(meta),
  ]),
);

/** The registry entry of a primitive type, if the catalog defines it. */
export const primitiveEntry = (type: string): PrimitiveEntry | undefined => REGISTRY.get(type);

/** Every entry, in catalog order. */
export const allPrimitives = (): PrimitiveEntry[] => [...REGISTRY.values()];
