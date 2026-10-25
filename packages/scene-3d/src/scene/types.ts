import type { V2, V3 } from "../expr/evaluate.js";
import type { MaterialName, ShapeName } from "./spec.js";

export interface ResolvedAtom {
  readonly el: string;
  readonly pos: V3;
}

/** `[i, j, order]`: 0-based atom indices and a bond order of 1 to 3. */
export type BondTriple = readonly [number, number, number];

/** Numeric, fully evaluated geometry inputs per shape: the only thing builders and the vertex estimate read. */
export interface GeometryMap {
  readonly box: { readonly size: V3 };
  readonly sphere: { readonly radius: number; readonly segments: number };
  readonly cylinder: {
    readonly radiusTop: number;
    readonly radiusBottom: number;
    readonly height: number;
    readonly segments: number;
  };
  readonly cone: { readonly radius: number; readonly height: number; readonly segments: number };
  readonly torus: { readonly radius: number; readonly tube: number };
  readonly plane: { readonly size: V2 };
  readonly arrow: { readonly from: V3; readonly to: V3; readonly radius: number };
  readonly line: { readonly points: readonly V3[] };
  readonly points: { readonly points: readonly V3[] };
  readonly tube: { readonly path: readonly V3[]; readonly radius: number };
  readonly extrude: { readonly outline: readonly V2[]; readonly depth: number };
  readonly lathe: { readonly profile: readonly V2[]; readonly segments: number };
  /** `heights[j * (segments + 1) + i]` is the height at grid node (i, j). */
  readonly surface: {
    readonly xRange: V2;
    readonly yRange: V2;
    readonly segments: number;
    readonly heights: readonly number[];
    readonly points?: readonly V3[];
  };
  readonly parametric: { readonly points: readonly V3[]; readonly radius: number };
  readonly molecule: {
    readonly atoms: readonly ResolvedAtom[];
    readonly bonds: readonly BondTriple[];
  };
  readonly label: { readonly text: string };
  readonly group: Readonly<Record<string, never>>;
}

export type GeometryOf<S extends ShapeName> = GeometryMap[S];
export type AnyGeometry = GeometryMap[ShapeName];

export interface ResolvedTransform {
  readonly position: V3;
  readonly rotation: V3;
  readonly scale: V3;
  /** The point rotation and scale turn about, in the parent frame. */
  readonly pivot: V3;
}

/** Appearance that can change without rebuilding geometry. */
export interface ResolvedLook {
  /** The spec's material; `materialOf` adds the shape default. */
  readonly material: MaterialName | undefined;
  readonly visible: boolean;
  readonly opacity: number;
}

/** One object, without its children. */
export interface OwnNode {
  readonly id: string;
  /** Spec path, e.g. `objects[2].children[0]`. */
  readonly path: string;
  readonly shape: ShapeName;
  /** Human name for descriptions and tables (the schema's `label`). */
  readonly label: string | undefined;
  /** Whether the reader can select it (the frame's `pick`). */
  readonly pick: boolean;
  readonly transform: ResolvedTransform;
  readonly look: ResolvedLook;
  readonly geometry: AnyGeometry;
}

export interface ResolvedNode extends OwnNode {
  readonly children: readonly ResolvedNode[];
}
