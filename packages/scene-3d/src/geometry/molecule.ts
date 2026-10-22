import {
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from "three";
import type { V3 } from "../expr/evaluate.js";
import { atomRadius, BOND_GAP, BOND_RADIUS } from "../molecule/elements.js";
import type { MaterialKit } from "../render/materials.js";
import type { BondTriple, GeometryMap, ResolvedAtom } from "../scene/types.js";
import { alignY } from "./paths.js";
import { sphereRings, TESSELLATION } from "./tessellation.js";

const vec = (p: V3): Vector3 => new Vector3(p[0], p[1], p[2]);

/** Offsets (in gap units) of the parallel sticks of a bond of each order. */
const STICK_OFFSETS: Readonly<Record<number, readonly number[]>> = {
  1: [0],
  2: [-0.5, 0.5],
  3: [-1, 0, 1],
};

/** A unit vector perpendicular to `direction`, stable for axis-aligned bonds. */
export function perpendicular(direction: Vector3): Vector3 {
  const helper =
    Math.abs(direction.clone().normalize().z) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
  return new Vector3().crossVectors(direction, helper).normalize();
}

interface Shared {
  readonly ball: BufferGeometry;
  readonly stick: BufferGeometry;
  readonly kit: MaterialKit;
}

function atomMesh(atom: ResolvedAtom, index: number, shared: Shared): Mesh {
  const mesh = new Mesh(shared.ball, shared.kit.atom(atom.el));
  mesh.position.copy(vec(atom.pos));
  mesh.scale.setScalar(atomRadius(atom.el));
  mesh.userData["atom"] = index;
  return mesh;
}

/** Half a stick from `a` towards the midpoint, coloured by `a`'s element. */
function halfStick(a: ResolvedAtom, b: ResolvedAtom, offset: Vector3, shared: Shared): Mesh {
  const start = vec(a.pos).add(offset);
  const mid = vec(a.pos).add(vec(b.pos)).multiplyScalar(0.5).add(offset);
  const delta = mid.clone().sub(start);
  const mesh = new Mesh(shared.stick, shared.kit.atom(a.el));
  mesh.position.copy(start.clone().add(mid).multiplyScalar(0.5));
  mesh.quaternion.copy(alignY(delta));
  mesh.scale.set(BOND_RADIUS, Math.max(delta.length(), 1e-4), BOND_RADIUS);
  return mesh;
}

/** The sticks of one bond; an index outside the atoms draws nothing. */
function bondMeshes(
  [i, j, order]: BondTriple,
  atoms: readonly ResolvedAtom[],
  shared: Shared,
): Mesh[] {
  const a = atoms[i];
  const b = atoms[j];
  if (!a || !b) return [];
  const side = perpendicular(vec(b.pos).sub(vec(a.pos)));
  return (STICK_OFFSETS[order] ?? [0]).flatMap((k) => {
    const offset = side.clone().multiplyScalar(k * BOND_GAP);
    return [halfStick(a, b, offset, shared), halfStick(b, a, offset, shared)];
  });
}

/** Ball-and-stick: one shared unit sphere and one shared open unit cylinder, scaled per atom and bond. O(atoms + bonds). */
export function buildMolecule(g: GeometryMap["molecule"], kit: MaterialKit): Object3D {
  const shared: Shared = {
    ball: new SphereGeometry(1, TESSELLATION.atomSegments, sphereRings(TESSELLATION.atomSegments)),
    stick: new CylinderGeometry(1, 1, 1, TESSELLATION.bondSegments, 1, true),
    kit,
  };
  const group = new Group();
  const atoms = g.atoms.map((atom, index) => atomMesh(atom, index, shared));
  const bonds = g.bonds.flatMap((bond) => bondMeshes(bond, g.atoms, shared));
  group.add(...atoms, ...bonds);
  return group;
}
