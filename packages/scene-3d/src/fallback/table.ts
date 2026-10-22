import type { Space3dProps } from "@aporia/core/generated";
import type { Scope, Space3dTable, Text } from "../api.js";
import { translator, type Translator } from "../a11y/i18n.js";
import { materialName } from "../materials/resolve.js";
import { flatten, resolveSpec } from "../scene/resolve.js";
import type { OwnNode } from "../scene/types.js";

const COLUMN_KEYS = [
  "table.id",
  "table.shape",
  "table.label",
  "table.material",
  "table.x",
  "table.y",
  "table.z",
  "table.visible",
] as const;

/** O(1) The cells of one object's row, in `COLUMN_KEYS` order. */
function rowOf(node: OwnNode, tr: Translator): string[] {
  const [x, y, z] = node.transform.position;
  return [
    node.id,
    tr.t(`shape.${node.shape}`),
    node.label ?? "",
    tr.t(`material.${materialName(node.look.material)}`),
    tr.number(x),
    tr.number(y),
    tr.number(z),
    tr.t(node.look.visible ? "value.yes" : "value.no"),
  ];
}

/**
 * O(objects) One row per object, children included, with its resolved placement. Headers and words come from the
 * catalog (or the host's `text.messages`); numbers are formatted for `text.locale`.
 */
export function toTable(props: Space3dProps, scope: Scope, text: Text): Space3dTable {
  const tr = translator(text);
  const nodes = flatten(resolveSpec(props, scope));
  return {
    columns: COLUMN_KEYS.map((key) => tr.t(key)),
    rows: nodes.map((node) => rowOf(node, tr)),
  };
}
