# Driver port: apps/api migration notes

This change does not edit `apps/api`. Its typecheck (`pnpm --filter @aporia/api typecheck`) exits 0 with 0 errors,
because `AporiaDb` keeps its postgres-js type. The list below is what apps/api must change before it can run on PGlite,
and some of it (listen, advisory lock, scope) applies to the postgres driver too.

## Type split

- `AporiaDb` (`driver/aporia-db.ts`, exported from the package root): `PostgresJsDatabase<AporiaSchema>`, unchanged from
  HEAD. Results keep their postgres-js shape, so existing apps/api code still compiles.
- `AporiaDriverDb`: driver-neutral base, `PgDatabase<PgQueryResultHKT, AporiaSchema>`. `DbDriver.orm`, the repositories,
  and `scope.ts` take this type. Both drivers satisfy it. Query results are `unknown` under this type.
- `AporiaTx`: transaction type of `AporiaDriverDb`.

Any apps/api parameter typed `AporiaDb` that receives a driver's `orm` must become `AporiaDriverDb` before it accepts a
PGlite handle. Renaming the type is type-only and does not change behaviour.

## Greps (apps/api/src, excluding tests)

| Pattern         | Files                                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.transaction(` | auth-store-rows, materials-store, learner-scope, credential-vault, job-store                                                                                                                           |
| `.execute(`     | auth-store-rows, auth-store, credential-vault, job-store, materials-store, learner-scope                                                                                                               |
| `.listen(`      | job-store (`connection.listen`, line 228). `adapters/metrics/server.ts:42` is an HTTP server: no change                                                                                                |
| `pg_advisory`   | credential-vault (line 55)                                                                                                                                                                             |
| `set_config`    | auth-store-rows, auth-store (via scoped), credential-vault, job-store, materials-store, learner-scope                                                                                                  |
| `SET ROLE`      | none                                                                                                                                                                                                   |
| `pg_notify`     | job-store (line 122, inside a transaction)                                                                                                                                                             |
| `AporiaDb`      | cli/rewrap-run(+test), graph-reader, learner-scope, auth-store-rows, materials-store, erasure-store, credential-vault, job-store, concept-links, auth-store, consent-policy, rate-limit/postgres-store |
| `postgres(`     | none: apps/api goes through `createClient`                                                                                                                                                             |
| `createClient(` | cli/rewrap-credentials (line 8, `maxConnections: 1`), composition/persistence (line 82), infrastructure/db/testing/postgres (lines 42, 47)                                                             |

## Per-file changes

**infrastructure/db/job-store.ts**

- Lines 70-71: `db.transaction` plus `set_config('app.user_id')` by hand. Use `driver.transaction` with `withUserScope`.
- Line 122: `pg_notify` inside the transaction. Keep it on `tx.execute`, or use `driver.notifications.notify` outside a transaction.
- Lines 77, 91, 134, 150, 154, 158, 173, 189, 208: `tx.execute` / `db.execute` results read as arrays. Wrap with `rowsOf`.
  Count reads use `rowCountOf`.
- Lines 218, 228-232: `connection.listen` on `client.sql` (postgres-js `Sql`). Use `driver.notifications.listen`, which
  returns the unlisten function. It must not be called from inside a transaction callback (NestedHandleError).

**infrastructure/db/credential-vault.ts**

- Lines 46-48 (`scoped`): `db.transaction` plus `set_config` without `SET LOCAL ROLE`. Use `withUserScope`.
- Line 55: `pg_advisory_xact_lock(hashtextextended(...))`. Not exercised by the packages/db suites on PGlite. Verify it there.
- Lines 258-261: `db.execute<{ privileged }>` read as `rows[0]?.privileged`. Wrap with `rowsOf`.
- Type-only: lines 2, 23, 46, 133, 153, 185, 202, 236, 257, 294, 317, 331.

**infrastructure/db/auth-store-rows.ts**

- Lines 16, 113: `AuthTx` and `db: AporiaDb` derive from the postgres-js type. Change to `AporiaDriverDb`.
- Lines 117-118: `db.transaction` plus `set_config` without `SET LOCAL ROLE`. Use `withUserScope`.

**infrastructure/db/auth-store.ts**

- Lines 48, 59, 69, 79, 91: `db.execute<...>` read through `first(rows, ...)`. Wrap with `rowsOf`.
- Lines 280, 362: `db.execute` side effects. Use `rowCountOf` where the count is read.
- Line 386: `rows.length` on an execute result. Wrap with `rowsOf`.
- Type-only: lines 11, 47, 55, 66, 76.

**infrastructure/db/materials-store.ts**

- Lines 118-119: `db.transaction` plus `set_config` by hand. Use `withUserScope`.
- Lines 128, 145, 170, 184, 195, 232, 268, 283, 302, 320, 339: `tx.execute` / `db.execute` results read as arrays.
  Wrap with `rowsOf`. Use `rowCountOf` for the write at line 232.
- Lines 239, 242, 256: raw writes. Check whether their counts are read.

**infrastructure/db/learner-scope.ts**

- Lines 8-9: `db.transaction` plus `set_config('app.learner_id')` with no `SET LOCAL ROLE`. Use `withLearnerScope`.
  This is the main RLS gap on superuser connections (see below).
- Type-only: `AporiaDb` import.

**infrastructure/db/erasure-store.ts, graph-reader.ts, concept-links.ts, consent-policy.ts, rate-limit/postgres-store.ts**

- Type-only (`AporiaDb` to `AporiaDriverDb`). These use drizzle builders (`db.select`, `db.delete`, `.returning()`), which
  already return arrays on both drivers.

**cli/rewrap-run.ts (and rewrap-run.test.ts)**

- Lines 2, 27, 36 (and 2, 31 in the test): `AporiaDb` to `AporiaDriverDb`. `RewrapConnection` should carry the driver port
  (`DbDriver`) rather than a postgres `Sql`.

**cli/rewrap-credentials.ts**

- Line 8: `createClient(url, { maxConnections: 1 })`. Use `createPostgresDriver({ url, maxConnections: 1 })`.

**composition/persistence.ts**

- Line 82: `createClient(config.DATABASE_URL)`. Build a `DbDriver` (postgres, or PGlite for desktop). Pass `driver.orm` and
  `driver.notifications` where `client.db` and `client.sql` are used now.

**infrastructure/db/testing/postgres.ts**

- Lines 42, 47: `createClient` with `maxConnections` 2 and 5. Use `createPostgresDriver`, or keep `createClient` for the
  postgres-only suites. Note the `*.db.test.ts` files that use `createClient` continue to compile.

## Behaviour changes to plan for

- **Result shape.** postgres-js returns a `RowList` (array with `.count`). PGlite returns `{ rows, fields, affectedRows }`.
  Read `execute` results through `rowsOf` / `rowCountOf` (`driver/result.ts`). `DbDriver.execute` already returns `Row[]`.
- **RLS on superuser connections.** The PGlite user is a superuser, and superusers bypass RLS unless the transaction runs
  `SET LOCAL ROLE aporia_app`. `withUserScope` and `withLearnerScope` do this. The hand-written `set_config` scopes in
  job-store, credential-vault, auth-store-rows, materials-store and learner-scope do not. On a login role that inherits
  `aporia_app` the extra statement is a no-op, so this is safe on hosted. On a superuser dev login those paths already
  bypass RLS today.
- **Scope helpers are not exported from the package root.** `withUserScope` and `withLearnerScope` live in
  `repositories/_shared/scope.ts`. Export them from `packages/db` before apps/api calls them.
- **Notifications.** `listen` is rejected inside a transaction callback (`NestedHandleError`). Single-connection PGlite
  would otherwise deadlock there.
- **int8.** postgres-js returns int8 as a string; PGlite returns a bigint. Cast in SQL (`::int`) or convert with `Number()`
  where raw `count(*)` results are read.
- **timestamptz from raw SQL.** Raw `execute` returns `timestamptz` as a string on both drivers, not a `Date` (verified in
  the parity suite). Any raw-SQL row mapper that expects a `Date` must parse it.
- **Migrations.** `migrate.ts` now runs `applyMigrations` (driver-agnostic) instead of drizzle's postgres-js migrator. The
  `drizzle.__drizzle_migrations` bookkeeping is the same, so both paths skip migrations already applied. Each migration runs
  in its own transaction. HEAD's comment in `migrate.ts` says the same, but drizzle's own transaction boundary was not
  confirmed in this work.

## Verification

- `pnpm --filter @aporia/api typecheck`: exit 0, 0 errors (before this change the apps/api baseline had 13 errors).
- `packages/db`: typecheck, lint, `pnpm lint:loc`, and `vitest run` (52 files, 348 tests, Docker up, none skipped).
- Not done: the `packages/db` repository suites on PGlite. The parity and runtime suites cover the port, migrations, RLS
  scope, claim_jobs, erase, notifications and the nested-handle guard on both drivers. `pg_advisory_xact_lock` on PGlite
  is not covered.

## Outside apps/api (not edited)

- `docs/rfc/RFC-almacenamiento-local.md` (lines 6, 45, 204) and `docs/adr/ADR-046-aporia-local-first-escritorio-sin-cuentas.md`
  mention `pglite-report.ts`, `pglite.spike.test.ts` and `pglite-open.ts`. The spike test and `pglite-migrate.ts` are deleted.
  `pglite-report.ts` now runs on the driver port.
