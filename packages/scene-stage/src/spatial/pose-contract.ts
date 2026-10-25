import { Space3dPropsSchema } from "@aporia/core/generated";
import { STAGE_LIMITS } from "../schema.js";
import type { MotionFrame } from "@aporia/scene-runtime/motion";
import type { CompiledStage } from "../types.js";
import type { StageNode } from "../schema.js";
import { validatePose } from "../resolve/properties.js";
const properties = new Set([
  "position",
  "rotation",
  "quaternion",
  "scale",
  "visible",
  "opacity",
  "role",
]);
/** Native spatial pieces have world transforms; 2D x/y fields do not move them. */
export function validateSpatialPose(pose: MotionFrame[string]): void {
  validatePose(pose);
  if (pose["role"] !== undefined && typeof pose["role"] !== "string")
    throw new Error("native spatial role must be a string");
  for (const key of Object.keys(pose))
    if (!properties.has(key))
      throw new Error(
        `unsupported native spatial property: ${key}; use position, scale or rotation for world transforms`,
      );
}
const references = new WeakMap<CompiledStage, Set<string>>();
export function validateSpatialFrame(stage: CompiledStage, frame: MotionFrame = {}): void {
  const known = spatialReferences(stage);
  for (const [ref, pose] of Object.entries(frame)) {
    const [id = "", part] = ref.split(".");
    if (!part || stage.byId.get(id)?.kind !== "space3d") continue;
    if (!known.has(ref)) throw new Error(`unknown native spatial object: ${ref}`);
    validateSpatialPose(pose);
  }
}
function spatialReferences(stage: CompiledStage): Set<string> {
  const cached = references.get(stage);
  if (cached) return cached;
  const known = new Set<string>();
  for (const node of stage.order) {
    if (node.kind !== "space3d") continue;
    const local = new Set<string>();
    collect(node.scene?.["objects"], node.id, local);
    validatePickLabels(node);
    local.forEach((ref) => {
      known.add(ref);
    });
  }
  references.set(stage, known);
  return known;
}
const objectSchema = Space3dPropsSchema.shape.objects.unwrap().element;
function validatePickLabels(node: StageNode): void {
  const props = Space3dPropsSchema.parse(node.scene);
  if (!props.pick) return;
  const pending: unknown[] = [...(props.objects ?? [])],
    labels = new Map((node.manipulate ?? []).map((b) => [b.object, b.label]));
  while (pending.length) {
    const object = objectSchema.parse(pending.pop());
    if (object.pick === false) continue;
    if (object.shape === "group") pending.push(...(object.children ?? []));
    else if (!hasLabel(labels.get(object.id) ?? object.label))
      throw new Error(`pickable native object requires a localized label: ${node.id}.${object.id}`);
  }
}
function hasLabel(value: string | undefined): boolean {
  return Boolean(value?.trim());
}
function collect(raw: unknown, space: string, ids: Set<string>, depth = 0): void {
  if (!Array.isArray(raw)) return;
  if (depth > STAGE_LIMITS.depth) throw new Error("native spatial hierarchy exceeds depth budget");
  for (const value of raw) {
    const object = objectSchema.parse(value),
      ref = `${space}.${object.id}`;
    if (ids.has(ref)) throw new Error(`ambiguous native spatial object: ${ref}`);
    if (ids.size >= STAGE_LIMITS.nodes)
      throw new Error("native spatial scene exceeds object budget");
    ids.add(ref);
    if (object.shape === "group") collect(object.children, space, ids, depth + 1);
    else if (object.children?.length)
      throw new Error(`children require a native spatial group: ${ref}`);
  }
}
export function validateSpatialPanels(order: readonly StageNode[]): void {
  const byId = new Map(order.map((node) => [node.id, node]));
  for (const node of order) {
    if (node.kind !== "space3d") continue;
    validatePanelCamera(node);
    let current: StageNode | undefined = node;
    while (current) {
      if (current.project)
        throw new Error(
          "project attaches SVG annotations to spatial objects; it cannot project a native canvas or its ancestors",
        );
      if (current.clip || current.mask)
        throw new Error(
          "native spatial panels use viewport clipping; SVG clip and mask are unsupported on their ancestors",
        );
      current = byId.get(current.parent ?? current.coordinates ?? "");
    }
  }
}
function validatePanelCamera(node: StageNode): void {
  const camera = Space3dPropsSchema.parse(node.scene).camera;
  if (camera && ["position", "target", "fov"].some((key) => Object.hasOwn(camera, key)))
    throw new Error(
      "native spatial framing belongs to viewports.camera; scene.camera supports orbit only",
    );
}
