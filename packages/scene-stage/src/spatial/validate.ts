import { Space3dPropsSchema } from "@aporia/core/generated";
import { STAGE_LIMITS, type StageNode } from "../schema.js";

/** A model gesture must be a direct parameter binding, never an inferred spatial meaning. */
export function validateManipulation(node: StageNode): void {
  if (!node.manipulate?.length) return;
  if (node.kind !== "space3d") throw new Error("piece manipulation requires space3d");
  const props = Space3dPropsSchema.parse(node.scene);
  const objects = new Map<string, { object: Record<string, unknown>; pickable: boolean }>();
  const walk = (list: readonly Record<string, unknown>[], pickable: boolean, depth = 0): void => {
    if (depth > STAGE_LIMITS.depth)
      throw new Error("native spatial hierarchy exceeds depth budget");
    for (const object of list) {
      if (objects.size >= STAGE_LIMITS.nodes)
        throw new Error("native spatial scene exceeds object budget");
      if (objects.has(String(object["id"]))) throw new Error("ambiguous native spatial object");
      const selected = pickable && object["pick"] !== false;
      objects.set(String(object["id"]), { object, pickable: selected });
      if (Array.isArray(object["children"]))
        walk(object["children"] as Record<string, unknown>[], selected, depth + 1);
    }
  };
  walk(props.objects ?? [], props.pick === true);
  const seen = new Set<string>();
  for (const b of node.manipulate) {
    const entry = objects.get(b.object);
    validateBinding(b, entry?.object, entry?.pickable ?? false);
    if (seen.has(b.object)) throw new Error("one model axis per manipulated piece");
    seen.add(b.object);
  }
}

function validateBinding(
  b: NonNullable<StageNode["manipulate"]>[number],
  object: Record<string, unknown> | undefined,
  pick: boolean,
): void {
  const axis = { x: 0, y: 1, z: 2 }[b.axis],
    position = object?.["position"] as unknown[] | undefined;
  if (!object || (position?.[axis] !== b.param && position?.[axis] !== `$${b.param}`))
    throw new Error(`piece ${b.object} position must directly bind ${b.param}`);
  if (!pick || object["pick"] === false) throw new Error("manipulated pieces must be pickable");
  if (b.min > b.max) throw new Error("invalid piece manipulation range");
}
