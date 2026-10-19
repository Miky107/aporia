import type { StoredTurn } from "./turn.js";

export type DuplicateOutcome = "replay" | "conflict";

const OUTCOME_BY_MATCH: Readonly<Record<"same" | "different", DuplicateOutcome>> = {
  same: "replay",
  different: "conflict",
};

/** Decides what a repeated (sessionId, clientSeq) submission means. Pure: no I/O. */
export function decideDuplicate(previous: Pick<StoredTurn, "fingerprint">, fingerprint: string): DuplicateOutcome {
  return OUTCOME_BY_MATCH[previous.fingerprint === fingerprint ? "same" : "different"];
}
