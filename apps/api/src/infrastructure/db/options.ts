import type { AporiaClient, RepositoryOptions } from "@aporia/db";
import type { Logger } from "../../ports/observability.js";
import type { Clock } from "../../ports/runtime.js";

export interface DbPersistenceOptions {
  readonly client: AporiaClient;
  readonly cipher?: RepositoryOptions["cipher"];
  readonly clock: Clock;
  readonly logger: Logger;
  /** Uuid generator for ids the tutor mints (moments). */
  readonly newId: () => string;
}
