# @aporia/db

Drizzle ORM schema, SQL migrations and repositories for PostgreSQL 16 with pgvector.
Source of truth: SPEC-14 (with the ADR-018 amendment) and ADR-024 (threads).

## Layout

- `src/schema/<pg-schema>/<table>.ts`: one file per table. Folders map to PostgreSQL schemas
  (`knowledge`, `learner`, `project`, `interaction`, `security`). Each folder has an `index.ts`.
- `src/schema/_shared/`: column builders (timestamptz, uuid primary key, bitemporal columns).
- `src/schema/_types/`: `vector(1024)` helper (`embedding1024`) and the tsvector type.
- `src/repositories/ports/`: repository interfaces and contract mirror types.
- `src/repositories/adapters/drizzle/`: Drizzle implementations of the ports.
- `src/repositories/_shared/`: ULID checks, length limits, learner scope, row helpers.
- `src/testing/`: Testcontainers harness (pgvector/pgvector:pg16) and fixtures.
- `migrations/`: `0000_extensions.sql` (pgvector, schemas), `0001_schema.sql` (generated tables),
  `0002_hardening.sql` (hand-written: triggers, RLS, indexes, deferred FKs, stub function).
- `drizzle.config.ts`, `src/client.ts`, `src/migrate.ts`, `src/config.ts`.

## Scripts

- `pnpm --filter @aporia/db db:generate`: diff `src/schema` against `migrations/` (offline).
- `pnpm --filter @aporia/db db:migrate`: apply migrations to `DATABASE_URL`.
- `pnpm --filter @aporia/db db:studio`: Drizzle Studio on `DATABASE_URL`.

`DATABASE_URL` must be exported in the shell. drizzle-kit does not load `.env` files, and
`db:migrate` reads the variable directly.

## Bitemporality: two timestamptz columns

ADR-018 requires validity intervals on `graph_nodes` and `graph_edges`. The package stores
them as `t_valid` and `t_invalid` (both `timestamptz`), not as a single `tstzrange`:

- Drizzle maps each column to a plain TypeScript `Date`, so repositories and fixtures need no
  range parsing.
- Indexes and filters stay simple (`t_invalid IS NULL` means "still valid"). Range operators
  and exclusion constraints can still be added later if a query needs them.
- `t_invalid` is nullable and `t_valid` defaults to `now()`, which matches "open-ended fact".

## Row-level security

- Every table with a learner, user or owner dimension has `ENABLE` and `FORCE ROW LEVEL
  SECURITY` plus one `tenant_isolation` policy (`USING` and `WITH CHECK`). `apply_rls()` in
  `0002_hardening.sql` installs them.
- Learner scope is the GUC `app.learner_id`. `withLearnerScope(db, learnerId, work)` opens a
  transaction and runs `set_config('app.learner_id', <id>, true)` before the work, so the
  setting never leaks across pooled connections.
- Tables without a direct learner column (`events`, `moments`, `source_spans`, `graph_edges`,
  and similar) check ownership through their parent via `IN (SELECT id FROM ...)`.
- Without a scope, policies compare against NULL and return no rows.

### Role requirements

The application connects as a role that:

- is a member of `aporia_app` (created NOLOGIN NOBYPASSRLS by the migration),
- does not own any table. FORCE makes RLS apply to owners too, but an owner can still alter or
  drop policies and triggers, so ownership stays with the migration role,
- does not have `BYPASSRLS` or `SUPERUSER`.

Superusers bypass RLS in PostgreSQL. The test suite therefore connects as a LOGIN role
(`aporia_test_login`) that inherits `aporia_app`, and uses the admin URL only for seeding and
trigger tests.

## Append-only rules

- `events`, `moments`, `protocol_snapshots` and `artifact_versions` reject UPDATE and DELETE
  through the `reject_mutation()` trigger, which raises `table ... is append-only`.
- `events` also rejects TRUNCATE.
- Appends to `events` use `INSERT ... ON CONFLICT (id) DO NOTHING`; a duplicate id returns null.

## Deferred foreign keys

Some references form cycles (`threads.last_moment_id` and `moments.thread_id`,
`threads.root_goal_node_id`, `artifacts.current_version_id`, `protocol_snapshots.experiment_id`).
The Drizzle schema stores these as plain `uuid` columns. `0002_hardening.sql` adds the foreign
keys as `DEFERRABLE INITIALLY DEFERRED`, so both sides can be written in one transaction.

## Stubs

- `interaction.rebuild_projections(session_id uuid)`: emits a NOTICE and does nothing. The real
  projection logic (learner_competencies, coverage_ledger, activities, moments timeline,
  reflections) is not specified yet.
- Erasure: no `erasures` table and no eraser role. Deleting learner data is not supported yet.
- `provider_credentials.encrypted_key` is a `text` column that is expected to hold ciphertext only.
  Encryption and key management are out of scope.
- `reflections` and `annotations` are not append-only at the database level yet.

## Ambiguities in the contracts

- `threads.root_goal_node_id`: contract types it as a string; the column is `uuid`.
- `moment.activityId` is not stored (no column in SPEC-14); the mirror type omits it.
- ADR-018 lists more append-only tables than the triggers cover.
- `threads.archived_at` duplicates `state = 'archived'`; both are kept.
- `consents.scope` is unconstrained JSON.
- Cost columns have no unit (decisions, tool_executions).
- `learners.user_id` is unique (added; not in SPEC-14).
- `projects.owner_id` and `permissions.user_id` have no foreign key to an auth table, since none
  exists yet.
- `sessions.mode` and `sessions.autonomy` are plain text, not enums.
- `graph_nodes.project_id` is NOT NULL, as in SPEC-14.
