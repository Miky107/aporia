import { asString, type Props } from "../../props/read.js";
import { calloutsAt } from "../callouts/items.js";
import { recordsOf } from "../shared/records.js";
import { widthOf } from "../text-frame/advance.js";

/** Role tags: 11px UI text in a gutter on the right of the text, at most this share of its width. */
export const TAG_SIZE = 11;
/** Tags are semibold: measured as regular text this much larger, so they never run into the prose. */
export const TAG_MEASURE = TAG_SIZE * 1.08;
export const TAG_GAP = 14;
/** Distinct roles that share a line are joined into one tag. */
export const TAG_SEP = " · ";
const MAX_SHARE = 0.3;

/** O(spans) The roles of the spans of `at` worth a tag: named, and not already named by a callout. */
export function taggedSpans(at: Props, primitives: readonly Props[]): Map<string, string> {
  const out = new Map<string, string>();
  if (at["roleTags"] === false) return out;
  const called = new Set(calloutsAt(primitives, asString(at["id"], "")).map((c) => c.piece));
  for (const span of recordsOf(at["spans"])) {
    const id = asString(span["id"], "");
    const role = asString(span["role"], "").trim();
    if (role !== "" && !called.has(id)) out.set(id, role);
  }
  return out;
}

/** A tag cut to less than this share of its role says too little; the frame then keeps no gutter. */
const MIN_SHOWN = 0.7;

/**
 * O(primitives x spans) Pixels the text-frame `frame` keeps on its right for the role tags of the annotated-texts on it
 * (hidden spans included, so revealing one never reflows the text): room for all its distinct roles on one line, capped;
 * 0 when there is no tag, or when the frame is so narrow that some role would lose more than 30% (roles then stay in
 * the highlights' titles).
 */
export function tagGutter(frame: string, primitives: readonly Props[], width: number): number {
  let widest = 0;
  let longestRole = 0;
  for (const at of primitives) {
    if (at["type"] !== "annotated-text" || at["on"] !== frame) continue;
    const roles = [...new Set(taggedSpans(at, primitives).values())];
    const all = roles.join(TAG_SEP);
    widest = Math.max(widest, widthOf(all, 0, all.length, TAG_MEASURE));
    for (const role of roles)
      longestRole = Math.max(longestRole, widthOf(role, 0, role.length, TAG_MEASURE));
  }
  if (widest === 0) return 0;
  const gutter = Math.round(Math.min(widest + TAG_GAP, width * MAX_SHARE));
  return gutter - TAG_GAP + 1 < longestRole * MIN_SHOWN ? 0 : gutter;
}
