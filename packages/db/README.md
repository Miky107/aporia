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
  `0002_hardening.sql` (hand-written: triggers, RLS, indexes, deferred FKs, stub function),
  `0003_graph_ai_layers.sql`, `0004_drop_legacy_mastery.sql`, `0005_contract_scope_unlocks_idx.sql`,
  `0006_graph_open_holds_idx.sql` (R-10, see below).
- `src/projections/`: versioned TS projector (pure handlers, registry, stores). `src/crypto/`:
  `FieldCipher` port, no-op adapter, sealed-envelope helpers.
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

## R-10: graph, AI invocations and projector

Migrations:

- `0003`: schemas `ai` and `graph`; `ai.invocations`; `events.learner_id` and `thread_id` with
  indexes and a documented backfill; shared versioned layer (`knowledge.curriculum_versions`,
  `prereq_closure`, `contract_scope`); per-learner `graph.nodes` and `graph.edges` (bitemporal,
  with provenance; node ids are uuidv5(source_event_id, ordinal)); `graph.mastery` (Beta),
  `graph.frontier`, `graph.review_queue`, `graph.projection_cursor`; `interaction.moment_pins`;
  `section_objective_links`; new `assessment_evidence` columns (kn_ids, event_id, moment_id,
  thread_id, item_hash).
- `0004`: backfills and merges the legacy mastery models into `graph.mastery`, turns
  `learner_competencies` into a compatibility view, adds RLS and grants, drops legacy columns
  (`moments.pinned_name`). Forward-safe; down-notes are in the file header.
- `0005`: indexes `contract_scope(contract_id, unlocks)` and `moment_pins(moment_id, pinned_at)`.
- `0006`: partial index `graph.edges(learner_id, kind, t_valid DESC, id) WHERE t_invalid IS NULL`
  for open holds per learner. `src/graph/holds.ts` orders by `t_valid DESC, id` and no earlier index
  leads with `kind` and `t_valid`, so the plan filtered the learner's edges by kind before sorting.
  Drizzle-generated from `src/schema/graph/edges.ts`.

RLS is direct (`learner_id = security.current_learner_id()`) on the new per-learner tables. The
shared layer is read-only for `aporia_app`; it is written only by the closure publisher
(`createClosurePublisher(admin)`), which serializes publishers with an advisory lock, rebuilds
`prereq_closure` with a depth-bounded (6), cycle-guarded recursive CTE and replaces scopes.

### Projector

- Handlers are pure and synchronous: `plan(event)` declares what to load, `apply(context)`
  returns deltas. A declarative registry maps event types (`evidence.recorded`,
  `interpretation.made`, `misconception.detected`, `moment.created`, `moment.pin`,
  `moment.unpin`, `graph.linked`, `system.tick`); other types only advance the cursor.
- `ProjectionStore` (`load`, `apply`, `advanceCursor`) has a Drizzle and an in-memory
  implementation. `projectEvent` runs in the same transaction as the event append, so mastery,
  frontier and review queue change only for the touched concept and its direct dependents
  (O(affected concepts)); projection is idempotent per cursor.
- `rebuildProjection(learnerId)` clears derived rows and replays events by keyset; it replaces
  the old plpgsql `rebuild_projections` stub.
- Pins: `moment_pins` is append-only history; the latest row decides the pin state.
- Sealing: event payloads and embedding text are wrapped in `{"$enc":1,"k":version,"ct":...}`
  through the `FieldCipher` port (`createRepositories(db, { cipher })`). The default adapter is
  a passthrough. Vectors stay unencrypted under RLS.
- Erasure: `repos.erasure.eraseLearner` deletes derived rows by `learner_id`, nulls embeddings
  and crypto-shreds append-only events and moments.

### Deferred (R-10)

- Dropping `project.graph_nodes` and `graph_edges`: claims, experiments and
  `threads.root_goal_node_id` reference them and need a project-layer design first.
- A privileged eraser that physically deletes append-only events and moments (shredding is used).
- A payload with a bad foreign key fails the whole append (no dead-letter path yet).
- Snapshots of 0003 and 0004 do not include `graph.nodes` and `graph.edges`; that DDL was moved
  by hand into 0003.
- Real encryption adapter and key management (only the port and the no-op adapter exist).

## Remaining stubs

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
