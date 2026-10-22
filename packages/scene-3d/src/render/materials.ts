import {
  Color,
  DoubleSide,
  LineBasicMaterial,
  LineDashedMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PointsMaterial,
  type Material,
} from "three";
import { resolveMaterial, type MaterialLook, type Space3dTheme } from "../materials/resolve.js";
import { elementLook } from "../molecule/elements.js";

export type SurfaceMaterial = MeshStandardMaterial | MeshPhysicalMaterial;

/** Remembered on every mesh material so hover / selection can restore it. */
export interface BaseEmissive {
  readonly color: string;
  readonly intensity: number;
}

function standardParams(look: MaterialLook) {
  return {
    color: new Color(look.color),
    roughness: look.roughness,
    metalness: look.metalness,
    transparent: look.transparent,
    opacity: look.opacity,
    depthWrite: !look.transparent,
    side: DoubleSide,
    emissive: new Color(look.color),
    emissiveIntensity: look.emissive,
  };
}

/** O(1) A three.js material for a resolved look: physical only when clearcoat / transmission are used. */
export function createSurfaceMaterial(look: MaterialLook): SurfaceMaterial {
  const material =
    look.kind === "physical"
      ? new MeshPhysicalMaterial({
          ...standardParams(look),
          clearcoat: look.clearcoat,
          clearcoatRoughness: 0.35,
          transmission: look.transmission,
          thickness: 0.4,
        })
      : new MeshStandardMaterial(standardParams(look));
  const base: BaseEmissive = { color: look.color, intensity: look.emissive };
  material.userData["baseEmissive"] = base;
  return material;
}

/** Materials one object needs, created lazily from its look; `dispose` frees all of them. */
export interface MaterialKit {
  readonly look: MaterialLook;
  surface(): SurfaceMaterial;
  line(): LineBasicMaterial;
  points(size: number): PointsMaterial;
  atom(element: string): SurfaceMaterial;
  dispose(): void;
}

function lineMaterial(look: MaterialLook): LineBasicMaterial {
  const params = {
    color: new Color(look.color),
    transparent: look.transparent,
    opacity: look.opacity,
  };
  return look.ghost
    ? new LineDashedMaterial({ ...params, dashSize: 0.08, gapSize: 0.06 })
    : new LineBasicMaterial(params);
}

/** O(1) A kit for one object; materials are made on first use and cached. */
export function createKit(
  name: string | undefined,
  theme: Space3dTheme,
  opacity: number,
): MaterialKit {
  const look = resolveMaterial(name, theme, opacity);
  const made: Material[] = [];
  const keep = <M extends Material>(m: M): M => (made.push(m), m);
  let surface: SurfaceMaterial | undefined;
  let line: LineBasicMaterial | undefined;
  const atoms = new Map<string, SurfaceMaterial>();
  return {
    look,
    surface: () => (surface ??= keep(createSurfaceMaterial(look))),
    line: () => (line ??= keep(lineMaterial(look))),
    points: (size) =>
      keep(
        new PointsMaterial({
          color: new Color(look.color),
          size,
          transparent: look.transparent,
          opacity: look.opacity,
        }),
      ),
    atom: (element) => {
      const hit = atoms.get(element);
      if (hit) return hit;
      const material = keep(
        createSurfaceMaterial({
          ...look,
          kind: "physical",
          color: elementLook(element).color,
          roughness: 0.35,
          metalness: 0,
          clearcoat: 0.6,
          emissive: 0.02,
        }),
      );
      atoms.set(element, material);
      return material;
    },
    dispose: () => {
      made.forEach((m) => {
        m.dispose();
      });
    },
  };
}
