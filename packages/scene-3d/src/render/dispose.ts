import type { BufferGeometry, Material, Object3D, Texture } from "three";

interface Disposable3d {
  readonly geometry?: BufferGeometry;
  readonly material?: Material | readonly Material[];
}

const released = new WeakSet<object>();

const isTexture = (v: unknown): v is Texture =>
  typeof v === "object" && v !== null && (v as { isTexture?: boolean }).isTexture === true;

/** Frees a material and every texture it holds (labels own a canvas texture). */
export function disposeMaterial(material: Material): void {
  if (released.has(material)) return;
  released.add(material);
  Object.values(material)
    .filter(isTexture)
    .forEach((t) => {
      if (!released.has(t)) {
        released.add(t);
        t.dispose();
      }
    });
  material.dispose();
}

/** O(nodes) Frees every geometry, material and texture under an object. Safe to call twice. */
export function disposeObject(object: Object3D): void {
  object.traverse((child) => {
    const { geometry, material } = child as Object3D & Disposable3d;
    if (geometry && !released.has(geometry)) {
      released.add(geometry);
      geometry.dispose();
    }
    const materials: readonly Material[] =
      material === undefined ? [] : Array.isArray(material) ? material : [material as Material];
    materials.forEach(disposeMaterial);
  });
}
