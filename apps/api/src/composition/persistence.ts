import { createClient } from "@aporia/db";
import type { AppConfig } from "../config.js";
import { createDbPersistence } from "../infrastructure/db/index.js";
import { createMemoryPersistence } from "../infrastructure/memory/index.js";
import type { Logger } from "../ports/observability.js";
import type { Persistence } from "../ports/persistence.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";

export interface PersistenceDeps {
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
}

/** Selects the storage backend by `APORIA_PERSISTENCE`. The db path opens a pool from `DATABASE_URL`. */
export function createPersistence(config: Pick<AppConfig, "APORIA_PERSISTENCE" | "DATABASE_URL">, deps: PersistenceDeps): Persistence {
  if (config.APORIA_PERSISTENCE === "memory" || config.DATABASE_URL === undefined) return createMemoryPersistence(deps);
  return createDbPersistence({ client: createClient(config.DATABASE_URL), clock: deps.clock, logger: deps.logger, newId: () => deps.ids.next() });
}
