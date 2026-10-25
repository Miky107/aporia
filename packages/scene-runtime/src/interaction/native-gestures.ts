import type { SceneSpec } from "@aporia/core";
interface StageGestureNode {
  readonly label?: string;
  readonly drag?: { readonly x?: string; readonly y?: string };
  readonly manipulate?: readonly { readonly param: string; readonly label: string }[];
}
/** Native gestures are explicit bindings, including valid bare parameter names. */
export function nativeGestureParams(spec: SceneSpec): ReadonlyMap<string, string> {
  const entries = spec.primitives
    .filter((p) => p.type === "stage")
    .flatMap((primitive) => [...nativeCompositionGestures(primitive.composition)]);
  return new Map(entries);
}
export function nativeCompositionGestures(input: unknown): ReadonlyMap<string, string> {
  const composition = input as { readonly nodes?: readonly StageGestureNode[] };
  return new Map((composition.nodes ?? []).flatMap(nodeBindings));
}

function nodeBindings(node: StageGestureNode): [string, string][] {
  const axes = [node.drag?.x, node.drag?.y].filter((name): name is string => name !== undefined);
  return [
    ...axes.map((name): [string, string] => [name, node.label ?? ""]),
    ...(node.manipulate ?? []).map((b): [string, string] => [b.param, b.label]),
  ];
}
