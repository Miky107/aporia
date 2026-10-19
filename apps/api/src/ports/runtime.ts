import type { EventBus } from "./event-bus.js";
import type { EventLog } from "./event-log.js";
import type { MomentRepository, SessionRepository, ThreadRepository, TurnRepository } from "./repositories.js";

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

/** Everything the application needs to read and write state. */
export interface Ports {
  readonly threads: ThreadRepository;
  readonly sessions: SessionRepository;
  readonly turns: TurnRepository;
  readonly moments: MomentRepository;
  readonly events: EventLog;
  readonly bus: EventBus;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}
