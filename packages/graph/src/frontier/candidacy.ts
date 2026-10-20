import { stateRank } from "../mastery/states.js";
import type { KnId } from "../mastery/types.js";
import type { MasteryView } from "./types.js";

const DEMONSTRATED_RANK = 2.5;
const PRACTICED_RANK = 2;
const INTRODUCED_RANK = 1;

function rankOf(mastery: MasteryView, knId: KnId): number {
  const row = mastery.get(knId);
  return row === undefined ? 0 : stateRank(row.state);
}

// R-10 section 3.3. null = not a candidate; otherwise whether it is a stretch
// (exactly one direct prerequisite sits at "introduced", the rest at practiced or above).
export function candidacy(mastery: MasteryView, knId: KnId, prereqs: readonly KnId[]): { stretch: boolean } | null {
  if (rankOf(mastery, knId) >= DEMONSTRATED_RANK) {
    return null;
  }
  const weak = prereqs.map((id) => rankOf(mastery, id)).filter((rank) => rank < PRACTICED_RANK);
  if (weak.length === 0) {
    return { stretch: false };
  }
  return weak.length === 1 && weak[0] === INTRODUCED_RANK ? { stretch: true } : null;
}
