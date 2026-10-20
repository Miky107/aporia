import type { Tutor, TurnInput } from "@aporia/tutor";
import type { Logger } from "../ports/observability.js";
import type { SessionPublisher } from "../ports/session-stream.js";

/** Runs accepted turns in the background and fans the tutor's stamped events out to the stream. */
export interface TurnRunner {
  start(input: TurnInput): void;
  /** Aborts every running turn and resolves once they have settled (graceful shutdown). */
  shutdown(): Promise<void>;
}

export interface TurnRunnerDeps {
  readonly tutor: Tutor;
  readonly publisher: SessionPublisher;
  readonly logger: Logger;
}

export function createTurnRunner(deps: TurnRunnerDeps): TurnRunner {
  const running = new Map<string, { readonly controller: AbortController; readonly done: Promise<void> }>();

  const run = async (input: TurnInput, signal: AbortSignal): Promise<void> => {
    try {
      const result = await deps.tutor.runTurn(input, { emit: (event) => { deps.publisher.publish(input.sessionId, event); } }, signal);
      deps.logger.debug({ sessionId: input.sessionId, turnId: input.turnId, status: result.status }, "turn.finished");
    } catch (error: unknown) {
      deps.logger.error({ sessionId: input.sessionId, turnId: input.turnId, reason: error instanceof Error ? error.message : String(error) }, "turn.failed");
    }
  };

  return {
    start: (input) => {
      const controller = new AbortController();
      const done = run(input, controller.signal).finally(() => { running.delete(input.turnId); });
      running.set(input.turnId, { controller, done });
    },
    shutdown: async () => {
      const active = [...running.values()];
      for (const turn of active) turn.controller.abort();
      await Promise.all(active.map((turn) => turn.done));
    },
  };
}
