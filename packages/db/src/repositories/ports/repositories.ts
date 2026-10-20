import type { AiInvocationRepository } from "./ai-invocation-repository";
import type { ClosureRepository } from "./closure-repository";
import type { ConsentRepository } from "./consent-repository";
import type { ErasureRepository } from "./erasure-repository";
import type { EventRepository } from "./event-repository";
import type { GraphRepository } from "./graph-repository";
import type { MasteryRepository } from "./mastery-repository";
import type { MomentRepository } from "./moment-repository";
import type { PinRepository } from "./pin-repository";
import type { ProjectionRepository } from "./projection-repository";
import type { SessionRepository } from "./session-repository";
import type { ThreadRepository } from "./thread-repository";

export interface Repositories {
  readonly threads: ThreadRepository;
  readonly sessions: SessionRepository;
  readonly moments: MomentRepository;
  readonly events: EventRepository;
  readonly consents: ConsentRepository;
  readonly pins: PinRepository;
  readonly graph: GraphRepository;
  readonly mastery: MasteryRepository;
  readonly invocations: AiInvocationRepository;
  readonly projection: ProjectionRepository;
  readonly erasure: ErasureRepository;
  readonly closure: ClosureRepository;
}
