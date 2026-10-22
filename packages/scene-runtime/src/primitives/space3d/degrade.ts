import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

/** O(objects) Every object in document order, group children right after their group (iterative, so depth is free). */
export function flattenObjects(objects: unknown): Props[] {
  const out: Props[] = [];
  const stack = recordsOf(objects).reverse();
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    out.push(next);
    stack.push(...recordsOf(next["children"]).reverse());
  }
  return out;
}

/** O(objects) Table rung: one row per object, by label, with its shape. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  return {
    type: "table",
    id: asString(props["id"], ""),
    columns: [
      { key: "object", label: templateOf(ctx.locale, "column.object") },
      { key: "shape", label: templateOf(ctx.locale, "column.shape") },
    ],
    rows: flattenObjects(props["objects"]).map((o) => {
      const id = asString(o["id"], "");
      return { id, object: asString(o["label"], id), shape: asString(o["shape"], "") };
    }),
  };
}
