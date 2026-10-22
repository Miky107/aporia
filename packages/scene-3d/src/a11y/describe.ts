import type { SelectionState } from "../interaction/selection.js";
import { materialName } from "../materials/resolve.js";
import type { OwnNode } from "../scene/types.js";
import type { Translator } from "./i18n.js";

/** The name a reader hears for an object: its label, or its id when it has none. */
export const nameOf = (node: OwnNode): string => node.label ?? node.id;

/** O(1) One sentence for a visible object: its name, shape and material. */
const itemSentence = (node: OwnNode, tr: Translator): string =>
  tr.t("describe.item", {
    name: nameOf(node),
    shape: tr.t(`shape.${node.shape}`),
    material: tr.t(`material.${materialName(node.look.material)}`),
  });

/** O(objects) The node with `id`, or undefined when no object has it. */
const byId = (nodes: readonly OwnNode[], id: string | undefined): OwnNode | undefined =>
  id === undefined ? undefined : nodes.find((n) => n.id === id);

/**
 * O(objects) Plain-language description of what is visible: the scene's size, one sentence per visible object,
 * then the keyboard focus and the selection when they are set.
 */
export function describeScene(
  nodes: readonly OwnNode[],
  selection: SelectionState,
  tr: Translator,
): string {
  const space = tr.t("space.name");
  const visible = nodes.filter((n) => n.look.visible);
  const lead =
    visible.length === 0
      ? tr.t("describe.empty", { space })
      : tr.t("describe.scene", { space, objects: tr.plural("unit.object", visible.length) });
  const focused = byId(nodes, selection.focused);
  const selected = byId(nodes, selection.selected);
  const tail = [
    focused === undefined ? undefined : tr.t("describe.focus", { name: nameOf(focused) }),
    selected === undefined ? undefined : tr.t("describe.selected", { name: nameOf(selected) }),
  ];
  return [
    lead,
    ...visible.map((n) => itemSentence(n, tr)),
    ...tail.filter((s): s is string => s !== undefined),
  ].join(" ");
}
