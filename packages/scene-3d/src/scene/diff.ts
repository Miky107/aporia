import type { OwnNode } from "./types.js";

/** What a re-resolved object needs: move it, restyle it, or rebuild its geometry. */
export interface UpdatePlan {
  readonly transform: boolean;
  readonly look: boolean;
  readonly geometry: boolean;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** O(size of the object) Compares two resolutions of one object. */
export function planUpdate(before: OwnNode, after: OwnNode): UpdatePlan {
  return {
    transform: !same(before.transform, after.transform),
    look: !same(before.look, after.look),
    geometry: !same(before.geometry, after.geometry),
  };
}

/** True when the plan changes anything at all. */
export const hasWork = (plan: UpdatePlan): boolean => plan.transform || plan.look || plan.geometry;
