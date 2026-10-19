import type { ConsentRepository } from "./consent-repository";
import type { EventRepository } from "./event-repository";
import type { MomentRepository } from "./moment-repository";
import type { SessionRepository } from "./session-repository";
import type { ThreadRepository } from "./thread-repository";

export interface Repositories {
  readonly threads: ThreadRepository;
  readonly sessions: SessionRepository;
  readonly moments: MomentRepository;
  readonly events: EventRepository;
  readonly consents: ConsentRepository;
}
