import type { GoldenSession } from "./session-schema";

/**
 * Port that plays a golden session against the system under test. Phase 0 defines the
 * port only; no driver is implemented, so the L2 runner reports sessions without running them.
 */
export interface SessionDriver {
  readonly name: string;
  /** Runs every turn in order and returns exactly one output per turn. */
  runSession(session: GoldenSession): Promise<readonly unknown[]>;
}
