import type { Utterance } from "@aporia/core/generated";
import type { SessionEvent } from "@aporia/core/generated";
import { DEFAULT_LANG } from "../domain/lang.js";
import type { Tutor, TutorSink } from "../domain/types.js";

/** Structural twin of `GoldenSession` in packages/evals (which exposes no entry point yet): an id and the learner's turns. */
export interface GoldenSessionLike {
  readonly id: string;
  /** Learner language of the whole session; falls back to the driver's `lang`, then to the product default. */
  readonly lang?: string | undefined;
  readonly turns: readonly { readonly user: string }[];
}

/** Structural twin of the evals `SessionDriver` port. */
export interface SessionDriverLike {
  readonly name: string;
  runSession(session: GoldenSessionLike): Promise<readonly unknown[]>;
}

export interface DriverOptions {
  readonly tutor: Tutor;
  readonly sessionId: string;
  readonly threadId: string;
  readonly lang?: string;
  readonly name?: string;
}

/** Replays a golden session through the real tutor and returns every event of the session stream, in order. */
export function createSessionDriver(o: DriverOptions): SessionDriverLike {
  return {
    name: o.name ?? "tutor",
    async runSession(session) {
      const events: SessionEvent[] = [];
      const sink: TutorSink = { emit: (e) => void events.push(e) };
      for (const [i, turn] of session.turns.entries()) {
        const utterance: Utterance = { clientSeq: i, lang: session.lang ?? o.lang ?? DEFAULT_LANG, modality: "text", text: turn.user };
        await o.tutor.runTurn(
          { sessionId: o.sessionId, threadId: o.threadId, turnId: `${session.id}-t${String(i)}`, utterance },
          sink,
          new AbortController().signal,
        );
      }
      return events;
    },
  };
}
