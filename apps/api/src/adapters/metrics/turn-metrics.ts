import type { Tutor } from "@aporia/tutor";
import type { AporiaMetrics } from "../../ports/metrics.js";

export type TurnOutcome = "completed" | "failed";

export type TurnMetrics = Pick<AporiaMetrics, "turns" | "turnDuration">;

/** Monotonic clock in milliseconds. Injected so tests never depend on wall time. */
export type MonotonicClock = () => number;

/**
 * Records every tutor turn: `aporia_turns_total{outcome}` and `aporia_turn_duration_seconds`. A turn that resolves
 * (including aborted and superseded ones, which are not errors) counts as completed; a turn that throws counts as
 * failed and the error propagates unchanged.
 */
export function withTurnMetrics(
  tutor: Tutor,
  metrics: TurnMetrics,
  clock: MonotonicClock = () => performance.now(),
): Tutor {
  const finish = (outcome: TurnOutcome, startedMs: number): void => {
    metrics.turns.inc({ outcome });
    metrics.turnDuration.observe((clock() - startedMs) / 1000);
  };
  return {
    runTurn: async (input, sink, signal) => {
      const startedMs = clock();
      try {
        const result = await tutor.runTurn(input, sink, signal);
        finish("completed", startedMs);
        return result;
      } catch (error: unknown) {
        finish("failed", startedMs);
        throw error;
      }
    },
  };
}
