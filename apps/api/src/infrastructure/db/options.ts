import type { AporiaClient, FieldCipher } from "@aporia/db";
import type { Logger } from "../../ports/observability.js";
import type { Clock } from "../../ports/runtime.js";

export interface DbPersistenceOptions {
  readonly client: AporiaClient;
  /** Seals learner content columns. Required: db persistence has no plaintext default. */
  readonly cipher: FieldCipher;
  readonly clock: Clock;
  readonly logger: Logger;
  /** Uuid generator for ids the tutor mints (moments). */
  readonly newId: () => string;
}
