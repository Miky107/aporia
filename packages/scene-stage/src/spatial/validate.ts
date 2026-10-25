import { Space3dPropsSchema } from "@aporia/core/generated";
import type { StageNode } from "../schema.js";

/** A model gesture must be a direct parameter binding, never an inferred spatial meaning. */
export function validateManipulation(node: StageNode): void {
  if (!node.manipulate?.length) return;
  if (node.kind !== "space3d") throw new Error("piece manipulation requires space3d");
  const props = Space3dPropsSchema.parse(node.scene);
  const objects = new Map<string, Record<string, unknown>>();
  const walk = (list: readonly Record<string, unknown>[]): void => {
    for (const object of list) {
      objects.set(String(object["id"]), object);
      if (Array.isArray(object["children"])) walk(object["children"] as Record<string, unknown>[]);
    }
  };
  walk(props.objects ?? []);
  const seen = new Set<string>();
  for (const b of node.manipulate) {
    validateBinding(b, objects.get(b.object), props.pick === true);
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
