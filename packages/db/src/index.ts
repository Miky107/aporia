export * from "./schema/index";
export * from "./config";
export * from "./client";
export * from "./migrate";
export * from "./repositories/index";
export type { FieldCipher, SealedField } from "./crypto/field-cipher";
export { noopCipher } from "./crypto/noop-cipher";
export type { AporiaDriverDb, AporiaTx } from "./driver/aporia-db";
export { withLearnerScope, withUserScope } from "./repositories/_shared/scope";
export {
  createPgliteDriver,
  createPostgresDriver,
  NestedHandleError,
  rowCountOf,
  rowsOf,
  type DbDriver,
  type DriverKind,
  type NotificationHandler,
  type Notifications,
  type PgliteDriverConfig,
  type PostgresDriverConfig,
  type Row,
  type ScriptRun,
  type Unlisten,
} from "./driver/index";
export {
  applyMigrations,
  firstFailure,
  type MigrationReport,
  type MigrationResult,
  type MigrationRunOptions,
  type StatementFailure,
} from "./migrations/runner";
