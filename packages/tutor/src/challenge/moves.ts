import type { ChallengeReplyInput } from "@aporia/core/generated";
import { filterMoves } from "../engine/moves.js";

export type ChallengeMove = ChallengeReplyInput["moves"][number];
export type ChallengeSupport = "independent" | "stepped";

/** The moves a challenge reply may use before policy: it looks at the work, never teaches or answers. */
export const CHALLENGE_MOVES: readonly ChallengeMove[] = [
  "note_on_work",
  "press_consequence",
  "elicit_justification",
  "reflect_back",
  "hint",
  "shift_scene",
];

/** independent_autonomy (policies.yaml) removes hints and scene shifts while the person works alone. */
export function challengeMoves(support: ChallengeSupport): ChallengeMove[] {
  const autonomy = support === "independent" ? "independent" : "guided";
  const allowed = new Set<string>(
    filterMoves(CHALLENGE_MOVES, { learner: { autonomy }, activity: { kind: "challenge" } }).moves,
  );
  return CHALLENGE_MOVES.filter((move) => allowed.has(move));
}
