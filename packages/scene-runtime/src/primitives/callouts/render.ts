import { asString, type Props } from "../../props/read.js";
import { isAnswered } from "../../reveal.js";
import { h, type VNode } from "../../vdom/index.js";
import { drawCallouts, type CalloutItem } from "../assembly/callouts.js";
import type { RenderCtx } from "../types.js";
import { itemsOf, textNow, type CalloutRef } from "./items.js";
import { landingKey, landingOf, type Landing } from "./targets.js";

/**
 * O(callouts x primitives) The callouts grouped by where they land (`landingKey`): the primitive they point into, or the
 * plot a frame and its marks share, so one column holds them all and its badges never overlap. In the order first written.
 */
export function byLanding(
  refs: readonly CalloutRef[],
  ctx: Pick<RenderCtx, "primitives">,
): Map<string, CalloutRef[]> {
  const groups = new Map<string, CalloutRef[]>();
  for (const ref of refs) {
    const key = landingKey(ref.owner, ctx);
    groups.set(key, [...(groups.get(key) ?? []), ref]);
  }
  return groups;
}

/** O(1) Pieces a callout at a whole structure may mean: its label as an id, or the label's first word ("affine / scf"). */
export const guessesOf = (label: string): string[] => {
  const plain = label.trim().toLowerCase();
  const first = plain.split(/[\s/,:;()]+/).find((w) => w !== "") ?? "";
  return [...new Set([plain, plain.replace(/\s+/g, "-"), first])].filter((g) => g !== "");
};

/**
 * O(guesses x landing) Where a callout lands: its piece, else (a callout at the whole primitive) the piece its label
 * names, so its leader still reaches what it talks about; else a free badge.
 */
function spotOf(ref: CalloutRef, landing: Landing): ReturnType<Landing["at"]> {
  const spot = landing.at(ref.piece, ref.owner);
  if (ref.piece !== "" || spot.anchor !== undefined) return spot;
  const guessed = guessesOf(ref.label)
    .map((piece) => landing.at(piece))
    .find((s) => s.anchor !== undefined);
  return guessed ?? spot;
}

/** O(branches) One callout placed in its target's column: a leader to its piece, or a free badge when it has none. */
function itemOf(ref: CalloutRef, landing: Landing, answered: boolean, ctx: RenderCtx): CalloutItem {
  const spot = spotOf(ref, landing);
  const column = landing[spot.side] ?? landing.right;
  const { text, readout } = textNow(ref, answered, ctx);
  return {
    n: ref.n,
    target: ref.target,
    text,
    readout,
    sub: ref.sub === "" ? undefined : ref.sub,
    anchor: spot.anchor ?? { x: column.x, y: column.y },
    free: spot.anchor === undefined,
    side: spot.side,
    hot: false,
    dim: spot.dim,
  };
}

/**
 * O(callouts log callouts + target layouts) Numbered badges in the columns beside each target, with leaders to their
 * pieces; states marked `reveal` show only once the question is answered.
 */
export function renderCallouts(props: Props, ctx: RenderCtx): VNode[] {
  const id = asString(props["id"], "");
  const answered = isAnswered(ctx.revealed);
  const drawn = [...byLanding(itemsOf(props), ctx)].flatMap(([key, refs]) => {
    const landing = landingOf(key, ctx);
    return drawCallouts(
      refs.map((ref) => itemOf(ref, landing, answered, ctx)),
      landing,
      id,
    );
  });
  return [h("g", { "data-primitive": "callouts", "data-id": id }, drawn)];
}
