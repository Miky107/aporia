import { BufferAttribute, type BufferGeometry, type Material, type Object3D } from "three";
interface Drawable extends Object3D {
  readonly geometry?: BufferGeometry;
  readonly material?: Material | readonly Material[];
}
type Pair = readonly [Drawable, Drawable];
/** Validate the complete replacement before mutating any retained render resource. */
export function retainGeometry(current: Object3D, next: Object3D): boolean {
  const pairs: Pair[] = [];
  if (!corresponding(current, next, pairs) || !consistentResources(pairs)) return false;
  const copied = new Set<Material>(),
    geometry = new Set<BufferGeometry>();
  for (const [target, source] of pairs) {
    if (target.geometry && source.geometry && !geometry.has(target.geometry)) {
      copyGeometry(target.geometry, source.geometry);
      geometry.add(target.geometry);
    }
    materials(target).forEach((material, index) => {
      const fresh = materials(source)[index];
      if (fresh && !copied.has(material)) {
        material.copy(fresh);
        material.needsUpdate = true;
        copied.add(material);
      }
    });
    target.position.copy(source.position);
    target.quaternion.copy(source.quaternion);
    target.scale.copy(source.scale);
    target.matrix.copy(source.matrix);
    target.matrixAutoUpdate = source.matrixAutoUpdate;
    target.matrixWorldNeedsUpdate = true;
    target.visible = source.visible;
    target.castShadow = source.castShadow;
    target.receiveShadow = source.receiveShadow;
  }
  return true;
}
function corresponding(a: Drawable, b: Drawable, pairs: Pair[]): boolean {
  if (a.type !== b.type || a.children.length !== b.children.length) return false;
  if (!sameGeometry(a.geometry, b.geometry) || !sameMaterials(a, b)) return false;
  pairs.push([a, b]);
  return a.children.every((child, i) =>
    corresponding(child as Drawable, b.children[i] as Drawable, pairs),
  );
}
function materials(object: Drawable): readonly Material[] {
  const material = object.material;
  if (material === undefined) return [];
  return Array.isArray(material) ? (material as readonly Material[]) : [material as Material];
}
function sameMaterials(a: Drawable, b: Drawable): boolean {
  const before = materials(a),
    after = materials(b);
  return (
    before.length === after.length &&
    before.every(
      (material, i) =>
        material.type === after[i]?.type && !hasTextures(material) && !hasTextures(after[i]),
    )
  );
}
function sameGeometry(a: BufferGeometry | undefined, b: BufferGeometry | undefined): boolean {
  if (!a || !b) return a === b;
  if (Object.keys(a.morphAttributes).length || Object.keys(b.morphAttributes).length) return false;
  const keys = Object.keys(a.attributes);
  return (
    keys.length === Object.keys(b.attributes).length &&
    keys.every((key) => sameAttribute(a.getAttribute(key), b.getAttribute(key))) &&
    sameAttribute(a.index, b.index)
  );
}
function sameAttribute(a: unknown, b: unknown): boolean {
  if (a === undefined || a === null || b === undefined || b === null) return a === b;
  return (
    a instanceof BufferAttribute &&
    b instanceof BufferAttribute &&
    a.itemSize === b.itemSize &&
    a.normalized === b.normalized &&
    a.array.constructor === b.array.constructor &&
    a.array.length === b.array.length
  );
}
function copyGeometry(target: BufferGeometry, source: BufferGeometry): void {
  for (const key of Object.keys(source.attributes))
    copyAttribute(target.getAttribute(key), source.getAttribute(key));
  if (target.index && source.index) copyAttribute(target.index, source.index);
  target.boundingBox = source.boundingBox?.clone() ?? null;
  target.boundingSphere = source.boundingSphere?.clone() ?? null;
  target.clearGroups();
  for (const group of source.groups) target.addGroup(group.start, group.count, group.materialIndex);
  target.setDrawRange(source.drawRange.start, source.drawRange.count);
}
function copyAttribute(target: unknown, source: unknown): void {
  if (!(target instanceof BufferAttribute && source instanceof BufferAttribute)) return;
  target.array.set(source.array);
  target.needsUpdate = true;
}

function hasTextures(material: Material | undefined): boolean {
  return (
    material !== undefined &&
    Object.values(material).some(
      (value) =>
        typeof value === "object" &&
        value !== null &&
        (value as { isTexture?: boolean }).isTexture === true,
    )
  );
}
/** Shared resources must keep the same correspondence; one material cannot become two colors. */
interface Correspondence {
  readonly resources: Map<object, object>;
  readonly buffers: Map<object, { buffer: object; delta: number }>;
}
function consistentResources(pairs: readonly Pair[]): boolean {
  const mapping: Correspondence = { resources: new Map(), buffers: new Map() };
  return pairs.every(
    ([a, b]) =>
      remember(a.geometry, b.geometry, mapping.resources) &&
      rememberAttributes(a.geometry, b.geometry, mapping) &&
      materials(a).every((material, i) => remember(material, materials(b)[i], mapping.resources)),
  );
}
function remember(
  a: object | undefined | null,
  b: object | undefined | null,
  map: Map<object, object>,
): boolean {
  if (!a || !b) return a === b;
  const previous = map.get(a);
  if (previous && previous !== b) return false;
  map.set(a, b);
  return true;
}
function rememberAttributes(
  a: BufferGeometry | undefined,
  b: BufferGeometry | undefined,
  mapping: Correspondence,
): boolean {
  if (!a || !b) return a === b;
  const pairs = [
    ...Object.keys(a.attributes).map((key) => [a.getAttribute(key), b.getAttribute(key)]),
    [a.index, b.index],
  ];
  return pairs.every(([before, after]) => {
    if (!before || !after) return before === after;
    return (
      before instanceof BufferAttribute &&
      after instanceof BufferAttribute &&
      remember(before, after, mapping.resources) &&
      rememberArray(before.array, after.array, mapping)
    );
  });
}
function rememberArray(
  a: BufferAttribute["array"],
  b: BufferAttribute["array"],
  mapping: Correspondence,
): boolean {
  if (!remember(a, b, mapping.resources)) return false;
  const previous = mapping.buffers.get(a.buffer),
    delta = b.byteOffset - a.byteOffset;
  if (previous && (previous.buffer !== b.buffer || previous.delta !== delta)) return false;
  mapping.buffers.set(a.buffer, { buffer: b.buffer, delta });
  return true;
}
