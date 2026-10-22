import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { flatten } from "./parts.js";
import { placeIllustration } from "./place.js";

/** O(parts) Leaves drawn now, and leaves hidden now (`visible` false, a hidden group or a `reveal` not yet due). */
export function deriveIllustration(props: Props, ctx: RenderCtx): Derived {
  const { rig } = placeIllustration(props, ctx);
  const leaves = flatten(rig.parts).filter((p) => p.el !== "group");
  const shown = leaves.filter((p) => rig.pose.get(p.id)?.shown === true).length;
  return { parts: shown, hidden: leaves.length - shown };
}
