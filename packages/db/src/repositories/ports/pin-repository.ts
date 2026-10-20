export interface MomentPin {
  readonly sourceEventId: string;
  readonly threadId: string;
  readonly momentId: string;
  readonly name: string;
  readonly pinnedAt: Date;
  readonly unpinnedAt: Date | null;
}

export interface PinCommand {
  // ULID of the moment.pin / moment.unpin event this command appends.
  readonly eventId: string;
  readonly sessionId: string;
  readonly momentId: string;
}

// Pins are a projection of moment.pin / moment.unpin events (moments stay append-only). Writing goes through
// the event log, so history, replay and the projection can never disagree.
export interface PinRepository {
  pin(learnerId: string, command: PinCommand & { readonly name: string }): Promise<MomentPin | null>;
  unpin(learnerId: string, command: PinCommand): Promise<void>;
  // Open pins of a thread, newest first; served by moment_pins_learner_thread_open_idx.
  listOpenByThread(learnerId: string, threadId: string): Promise<MomentPin[]>;
  // Every pin/unpin of one moment, oldest first.
  history(learnerId: string, momentId: string): Promise<MomentPin[]>;
}
