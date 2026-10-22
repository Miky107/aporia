import { Group, Mesh, type BufferGeometry, type Object3D } from "three";
import type { MaterialName, ShapeName } from "../scene/spec.js";
import type { MaterialKit } from "../render/materials.js";
import type { GeometryOf } from "../scene/types.js";
import { buildLabel } from "./label.js";
import { buildMolecule } from "./molecule.js";
import { buildArrow, buildLine, buildParametric, buildPoints, buildTube } from "./paths.js";
import {
  boxGeometry,
  coneGeometry,
  cylinderGeometry,
  extrudeGeometry,
  latheGeometry,
  planeGeometry,
  sphereGeometry,
  surfaceGeometry,
  torusGeometry,
} from "./solids.js";

type Builder<S extends ShapeName> = (g: GeometryOf<S>, kit: MaterialKit) => Object3D;

/** A solid shape: one mesh with the object's surface material, casting and receiving soft shadows. */
const solid =
  <S extends ShapeName>(make: (g: GeometryOf<S>) => BufferGeometry): Builder<S> =>
  (g, kit) => {
    const mesh = new Mesh(make(g), kit.surface());
    mesh.castShadow = !kit.look.transparent;
    mesh.receiveShadow = true;
    return mesh;
  };

/** Shape → three.js content. Declarative; adding a shape means one row here, one in geometry-fields and one in tessellation. */
export const BUILDERS: { readonly [S in ShapeName]: Builder<S> } = {
  box: solid(boxGeometry),
  sphere: solid(sphereGeometry),
  cylinder: solid(cylinderGeometry),
  cone: solid(coneGeometry),
  torus: solid(torusGeometry),
  plane: solid(planeGeometry),
  extrude: solid(extrudeGeometry),
  lathe: solid(latheGeometry),
  surface: solid(surfaceGeometry),
  arrow: buildArrow,
  line: buildLine,
  points: buildPoints,
  tube: buildTube,
  parametric: buildParametric,
  molecule: buildMolecule,
  label: buildLabel,
  group: () => new Group(),
};

/** Materials a shape uses when the spec names none. */
export const DEFAULT_MATERIAL_BY_SHAPE: Partial<Readonly<Record<ShapeName, MaterialName>>> = {
  label: "ink",
  line: "ink",
  points: "ink",
};

/** O(generated vertices) Builds the content of one object (children excluded). */
export function buildContent<S extends ShapeName>(
  shape: S,
  geometry: GeometryOf<S>,
  kit: MaterialKit,
): Object3D {
  const content = (BUILDERS[shape] as Builder<S>)(geometry, kit);
  content.traverse((child) => {
    child.castShadow ||= child instanceof Mesh && !kit.look.transparent;
  });
  return content;
}
