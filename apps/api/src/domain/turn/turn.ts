import { canonicalJson } from "./fingerprint.js";

/** A learner utterance as accepted by the domain. `body` is stored and replayed verbatim. */
export interface TurnCommand {
  readonly clientSeq: number;
  readonly fromMomentId?: string | null | undefined;
  readonly body: Readonly<Record<string, unknown>>;
}

export interface StoredTurn {
  readonly id: string;
  readonly sessionId: string;
  readonly clientSeq: number;
  readonly fingerprint: string;
  readonly createdAt: Date;
}

export interface NewTurnInput {
  readonly id: string;
  readonly sessionId: string;
  readonly command: TurnCommand;
  readonly now: Date;
}

export function createTurn(input: NewTurnInput): StoredTurn {
  return {
    id: input.id,
    sessionId: input.sessionId,
    clientSeq: input.command.clientSeq,
    fingerprint: canonicalJson(input.command.body),
    createdAt: input.now,
  };
}
