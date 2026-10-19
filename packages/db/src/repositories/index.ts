import type { AporiaDb } from "../client";
import { createDrizzleConsentRepository } from "./adapters/drizzle/consent-repository";
import { createDrizzleEventRepository } from "./adapters/drizzle/event-repository";
import { createDrizzleMomentRepository } from "./adapters/drizzle/moment-repository";
import { createDrizzleSessionRepository } from "./adapters/drizzle/session-repository";
import { createDrizzleThreadRepository } from "./adapters/drizzle/thread-repository";
import type { Repositories } from "./ports/repositories";

export function createRepositories(db: AporiaDb): Repositories {
  return {
    threads: createDrizzleThreadRepository(db),
    sessions: createDrizzleSessionRepository(db),
    moments: createDrizzleMomentRepository(db),
    events: createDrizzleEventRepository(db),
    consents: createDrizzleConsentRepository(db),
  };
}

export { EntityNotFoundError } from "./_shared/rows";
export * from "./ports/index";
