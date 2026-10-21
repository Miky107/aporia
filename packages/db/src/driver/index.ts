export type { AporiaDriverDb, AporiaTx } from "./aporia-db";
export { NestedHandleError } from "./guard";
export { rowCountOf, rowsOf } from "./result";
export { createPgliteDriver, type PgliteDriverConfig } from "./pglite-driver";
export { createPostgresDriver, type PostgresDriverConfig } from "./postgres-driver";
export type {
  DbDriver,
  DriverKind,
  NotificationHandler,
  Notifications,
  Row,
  ScriptRun,
  Unlisten,
} from "./types";
