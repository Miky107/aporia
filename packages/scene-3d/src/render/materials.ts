import {
  Color,
  DoubleSide,
  LineBasicMaterial,
  LineDashedMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PointsMaterial,
  SpriteMaterial,
  type Texture,
  type Material,
} from "three";
import { resolveMaterial, type MaterialLook, type Space3dTheme } from "../materials/resolve.js";
import { disposeMaterial } from "./dispose.js";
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
  readonly opacity: number;
  surface(): SurfaceMaterial;
  line(): LineBasicMaterial;
  points(size: number): PointsMaterial;
  atom(element: string): SurfaceMaterial;
  sprite(map?: Texture): SpriteMaterial;
  setColor(color: string | undefined): boolean;
  restyle(theme: Space3dTheme, opacity: number): void;
  setOpacityFactor(factor: number): void;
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
  let look = resolveMaterial(name, theme, opacity);
  const made: Material[] = [];
  let factor = 1,
    color: string | undefined;
  const keep = <M extends Material>(m: M): M => {
    made.push(m);
    restyleMaterials([m], look, color);
    materialOpacity([m], look.opacity * factor * colorAlpha(color));
    return m;
  };
  let surface: SurfaceMaterial | undefined;
  let line: LineBasicMaterial | undefined;
  const atoms = new Map<string, SurfaceMaterial>();
  return {
    get look() {
      return look;
    },
    get opacity() {
      return made.length ? look.opacity * factor * colorAlpha(color) : 0;
    },
    surface: () => (surface ??= keep(createSurfaceMaterial(look))),
    line: () => (line ??= keep(lineMaterial(look))),
    points: (size) => keep(pointsMaterial(look, size)),
    atom: (element) => {
      const hit = atoms.get(element);
      if (hit) return hit;
      const material = keep(atomMaterial(look, element));
      atoms.set(element, material);
      return material;
    },
    sprite: (map) => keep(spriteMaterial(map)),
    setColor: (value) => {
      if (color === value) return false;
      color = value;
      restyleMaterials(made, look, color);
      materialOpacity(made, look.opacity * factor * colorAlpha(color));
      return true;
    },
    setOpacityFactor: (value) => {
      factor = Math.max(0, Math.min(1, value));
      materialOpacity(made, look.opacity * factor * colorAlpha(color));
    },
    restyle: (nextTheme, nextOpacity) => {
      look = resolveMaterial(name, nextTheme, nextOpacity);
      restyleMaterials(made, look, color);
      materialOpacity(made, look.opacity * factor * colorAlpha(color));
    },
    dispose: () => {
      made.forEach((m) => {
        disposeMaterial(m);
      });
    },
  };
}

function restyleMaterials(
  materials: readonly Material[],
  look: MaterialLook,
  override?: string,
): void {
  for (const m of materials) {
    const effective = {
      ...look,
      ...(m.userData["fixedSurface"] as Partial<MaterialLook> | undefined),
    };
    const color = (m as Material & { color?: Color }).color;
    const resolvedColor =
      override ??
      (typeof m.userData["fixedColor"] === "string" ? m.userData["fixedColor"] : look.color);
    color?.set(colorInk(resolvedColor));
    m.opacity = look.opacity;
    m.transparent = look.transparent;
    m.depthWrite = !look.transparent;
    m.needsUpdate = true;
    if (m instanceof MeshStandardMaterial) {
      m.roughness = effective.roughness;
      m.metalness = effective.metalness;
      m.userData["baseEmissive"] = {
        color: colorInk(resolvedColor),
        intensity: effective.emissive,
      };
      m.emissive.set(colorInk(resolvedColor));
      m.emissiveIntensity = effective.emissive;
    }
  }
}

function materialOpacity(materials: readonly Material[], alpha: number): void {
  for (const m of materials) {
    m.opacity = alpha;
    const transparent = alpha < 1 || m.userData["alphaMask"] === true;
    if (m.transparent !== transparent) {
      m.transparent = transparent;
      m.depthWrite = !transparent;
      m.needsUpdate = true;
    }
  }
}

function atomMaterial(look: MaterialLook, element: string): SurfaceMaterial {
  const color = elementLook(element).color;
  const material = createSurfaceMaterial({
    ...look,
    kind: "physical",
    color,
    roughness: 0.35,
    metalness: 0,
    clearcoat: 0.6,
    emissive: 0.02,
  });
  material.userData["fixedColor"] = color;
  material.userData["fixedSurface"] = { roughness: 0.35, metalness: 0, emissive: 0.02 };
  return material;
}

function pointsMaterial(look: MaterialLook, size: number): PointsMaterial {
  return new PointsMaterial({
    color: new Color(look.color),
    size,
    transparent: look.transparent,
    opacity: look.opacity,
  });
}
function spriteMaterial(map?: Texture): SpriteMaterial {
  const material = new SpriteMaterial({ map: map ?? null });
  material.userData["alphaMask"] = true;
  return material;
}

function colorAlpha(color: string | undefined): number {
  return color && /^#[a-f\d]{8}$/i.test(color) ? parseInt(color.slice(7), 16) / 255 : 1;
}

function colorInk(color: string): string {
  return /^#[a-f\d]{8}$/i.test(color) ? color.slice(0, 7) : color;
}
