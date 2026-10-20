import type { AporiaDb } from "../client";
import { type FieldCipher } from "../crypto/field-cipher";
import { noopCipher } from "../crypto/noop-cipher";
import { createDrizzleAiInvocationRepository } from "./adapters/drizzle/ai-invocation-repository";
import { createDrizzleClosureRepository } from "./adapters/drizzle/closure-repository";
import { createDrizzleConsentRepository } from "./adapters/drizzle/consent-repository";
import { createDrizzleErasureRepository } from "./adapters/drizzle/erasure-repository";
import { createDrizzleEventRepository } from "./adapters/drizzle/event-repository";
import { createDrizzleGraphRepository } from "./adapters/drizzle/graph-repository";
import { createDrizzleMasteryRepository } from "./adapters/drizzle/mastery-repository";
import { createDrizzleMomentRepository } from "./adapters/drizzle/moment-repository";
import { createDrizzlePinRepository } from "./adapters/drizzle/pin-repository";
import { createDrizzleProjectionRepository } from "./adapters/drizzle/projection-repository";
import { createDrizzleSessionRepository } from "./adapters/drizzle/session-repository";
import { createDrizzleThreadRepository } from "./adapters/drizzle/thread-repository";
import type { Repositories } from "./ports/repositories";

export interface RepositoryOptions {
  // Seals events.payload, moments.spec and graph.nodes.body. Defaults to the no-op (plaintext) cipher.
  readonly cipher?: FieldCipher;
}

export function createRepositories(db: AporiaDb, options: RepositoryOptions = {}): Repositories {
  const cipher = options.cipher ?? noopCipher;
  return {
    threads: createDrizzleThreadRepository(db),
    sessions: createDrizzleSessionRepository(db),
    moments: createDrizzleMomentRepository(db, cipher),
    events: createDrizzleEventRepository(db, cipher),
    consents: createDrizzleConsentRepository(db),
    pins: createDrizzlePinRepository(db, cipher),
    graph: createDrizzleGraphRepository(db, cipher),
    mastery: createDrizzleMasteryRepository(db),
    invocations: createDrizzleAiInvocationRepository(db),
    projection: createDrizzleProjectionRepository(db, cipher),
    erasure: createDrizzleErasureRepository(db, cipher),
    closure: createDrizzleClosureRepository(db),
  };
}

export { EntityNotFoundError } from "./_shared/rows";
export * from "./ports/index";
export { createClosurePublisher } from "./adapters/drizzle/closure-publisher";
export type { ClosurePublisher, PublishRequest, PublishResult, ScopeSpec } from "./adapters/drizzle/closure-publisher";
