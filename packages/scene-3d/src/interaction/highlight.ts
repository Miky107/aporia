import { Color, MeshStandardMaterial, type Material, type Object3D } from "three";
import type { BaseEmissive } from "../render/materials.js";
import type { SelectionState } from "./selection.js";

export type Emphasis = "none" | "hover" | "selected";

/** Emissive glow per emphasis, in the accent colour (never a success / error hue). */
export const EMPHASIS_INTENSITY: Readonly<Record<Exclude<Emphasis, "none">, number>> = {
  hover: 0.22,
  selected: 0.38,
};

/**
 * O(1) Emphasis of one object. Selected or highlighted objects glow at full strength; the keyboard focus
 * gets the lighter hover glow unless it is also selected.
 */
export function emphasisFor(
  id: string,
  selection: SelectionState,
  highlight: ReadonlySet<string>,
): Emphasis {
  if (id === selection.selected || highlight.has(id)) return "selected";
  return id === selection.focused ? "hover" : "none";
}

const materialsOf = (object: Object3D): Material[] => {
  const material = (object as Object3D & { material?: Material | Material[] }).material;
  return material === undefined ? [] : Array.isArray(material) ? material : [material];
};

function emphasize(material: MeshStandardMaterial, emphasis: Emphasis, accent: string): void {
  const base = material.userData["baseEmissive"] as BaseEmissive | undefined;
  if (emphasis === "none") {
    material.emissive = new Color(base?.color ?? "#000000");
    material.emissiveIntensity = base?.intensity ?? 0;
    return;
  }
  material.emissive = new Color(accent);
  material.emissiveIntensity = EMPHASIS_INTENSITY[emphasis];
}

/** O(meshes) Glows (or restores) every surface material under an object. Lines and labels are left as they are. */
export function setEmphasis(object: Object3D, emphasis: Emphasis, accent: string): void {
  object.traverse((child) => {
    materialsOf(child)
      .filter((m): m is MeshStandardMaterial => m instanceof MeshStandardMaterial)
      .forEach((m) => {
        emphasize(m, emphasis, accent);
      });
  });
}
