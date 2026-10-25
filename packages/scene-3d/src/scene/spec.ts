import { Space3dPropsSchema, type Space3dProps } from "@aporia/core/generated";

// Every spec type is derived from the generated schema (packages/core/generated/primitives.ts). Nothing here mirrors it by hand.

/** One object of a frame. The schema gives every shape field to every shape; `shape` decides which ones apply. */
export type Space3dObject = NonNullable<Space3dProps["objects"]>[number];
export type ShapeName = Space3dObject["shape"];
export type MaterialName = NonNullable<Space3dObject["material"]>;
/** A number, or an expression of the core language (`"$flexion * pi / 180"`, or a bare name of a scope value). */
export type Num = number | string;
/** A list of numbers or expressions. */
export type Vector = readonly Num[];

/** A spec object with its spec path, e.g. `objects[2].children[0]`. */
export interface PathedObject {
  readonly object: Space3dObject;
  readonly path: string;
}

/** Exhaustive over the schema's shapes: a shape added to the schema fails to compile until it is listed here. */
const SHAPE_KEYS: Readonly<Record<ShapeName, true>> = {
  box: true,
  sphere: true,
  cylinder: true,
  cone: true,
  torus: true,
  plane: true,
  arrow: true,
  line: true,
  points: true,
  tube: true,
  extrude: true,
  lathe: true,
  surface: true,
  parametric: true,
  molecule: true,
  label: true,
  group: true,
};

export const isShapeName = (value: unknown): value is ShapeName =>
  typeof value === "string" && Object.hasOwn(SHAPE_KEYS, value);

const childSchema = Space3dPropsSchema.shape.objects.unwrap().element;
/** Nested objects use the same strict contract; malformed children cannot silently disappear. */
export const childrenOf = (object: Space3dObject): Space3dObject[] =>
  object.shape === "group" ? (object.children ?? []).map((child) => childSchema.parse(child)) : [];

/** Top-level objects of a frame. */
export const objectsOf = (props: Space3dProps): Space3dObject[] => props.objects ?? [];
