import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { itemsOf } from "./items.js";
import { byLanding } from "./render.js";
import { landingOf } from "./targets.js";

/** O(callouts + target layouts) Callouts drawn, and those whose target primitive and piece were found. */
export function deriveCallouts(props: Props, ctx: RenderCtx): Derived {
  const refs = itemsOf(props);
  const placed = [...byLanding(refs, ctx)].reduce((sum, [key, group]) => {
    const landing = landingOf(key, ctx);
    return sum + group.filter((ref) => landing.at(ref.piece, ref.owner).found).length;
  }, 0);
  return { count: refs.length, placed };
}
