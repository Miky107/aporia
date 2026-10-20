import type { SessionEvent } from "@aporia/core/generated";
import type { GoldenSession } from "./session-schema";

/** Plays a golden session against the system under test (a tutor, or a recording of one). */
export interface SessionDriver {
  readonly name: string;
  /** Runs every turn in order and returns the flat session event stream; turn `i` carries `data.turnId` `<id>-t<i>`. */
  runSession(session: GoldenSession, signal: AbortSignal): Promise<readonly SessionEvent[]>;
}

/** The turn id the tutor session driver stamps on every event of turn `index`. */
export const turnIdOf = (sessionId: string, index: number): string => `${sessionId}-t${String(index)}`;
