import type { Move } from "../domain/types.js";

/**
 * The planner picks from what decide allows AND what the discovery state admits (SPEC-05 §1).
 * An empty intersection keeps decide's set, so a hard constraint of the turn (a figure request, a safety reply) is never lost.
 */
export function narrowMoves(allowed: readonly Move[], admitted: readonly Move[]): readonly Move[] {
  const both = allowed.filter((m) => admitted.includes(m));
  return both.length > 0 ? both : allowed;
}
