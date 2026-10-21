import type { DbDriver, FieldCipher } from "@aporia/db";
import type { Logger } from "../../ports/observability.js";
import type { Clock } from "../../ports/runtime.js";

export interface DbPersistenceOptions {
  /** Runs the repositories through `driver.orm`. Closing the options closes the driver. */
  readonly driver: DbDriver;
  /** Seals learner content columns. Required: db persistence has no plaintext default. */
  readonly cipher: FieldCipher;
  readonly clock: Clock;
  readonly logger: Logger;
  /** Uuid generator for ids the tutor mints (moments). */
  readonly newId: () => string;
}
