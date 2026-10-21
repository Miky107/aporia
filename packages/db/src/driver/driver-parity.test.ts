// The database behaviour the app depends on, run through the driver port on both drivers: migrations, RLS, search,
// pgvector, job claims, privacy erase and type mapping. The postgres half skips without Docker.
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { applyMigrations } from "../migrations/runner";
import { withLearnerScope, withUserScope } from "../repositories/_shared/scope";
import {
  type Access,
  describeDriver,
  EXPECTED_MIGRATIONS,
  insertId,
  pgliteTarget,
  postgresTarget,
  type RegisterGroup,
  rejectionText,
  runAsAppRole,
  runRows,
  seedTrail,
  sparseVector,
} from "../testing/driver-harness";
import { executeRows } from "./result";
import type { DbDriver } from "./types";

const NEAREST_SPANS = `SELECT position FROM knowledge.source_spans ORDER BY embedding <=> $1::vector LIMIT 3`;
const MOMENTS_OF_THREAD = `SELECT count(*)::int AS n FROM interaction.moments WHERE thread_id = $1`;
const EVENTS_OF_SESSION = `SELECT count(*)::int AS n FROM interaction.events WHERE session_id = $1`;
// int8 literal, vector, jsonb, bytea, citext and timestamptz from one statement.
const TYPE_PROBE = `SELECT 9007199254740993::bigint AS n, '[1,2,3]'::vector AS v, '{"a":1}'::jsonb AS j, '\\x0102'::bytea AS b, 'Ab@x.io'::citext AS c, now() AS ts`;

async function countWhere(driver: DbDriver, text: string, id: string): Promise<number> {
  return (await runRows<{ n: number }>(driver, text, [id]))[0]?.n ?? -1;
}

const registerMigrationTests: RegisterGroup = (access: Access) => {
  describe("migrations", () => {
    it("reports every journal entry in order", () => {
      const { harness, report } = access();
      // PGlite starts empty, so every entry is applied; postgres was migrated by global setup.
      const expected = harness.kind === "pglite" ? "applied" : "already-applied";
      expect(report.results.map((result) => result.status)).toEqual(
        Array.from({ length: EXPECTED_MIGRATIONS }, () => expected),
      );
      expect(report.ok).toBe(true);
    });

    it("records every migration in drizzle's bookkeeping table", async () => {
      const { harness } = access();
      const rows = await runRows<{ n: number }>(
        harness.admin,
        `SELECT count(*)::int AS n FROM "drizzle"."__drizzle_migrations"`,
      );
      expect(rows[0]?.n).toBe(EXPECTED_MIGRATIONS);
    });

    it("applies nothing when run again", async () => {
      const { harness } = access();
      const again = await applyMigrations(harness.admin);
      expect(again.ok).toBe(true);
      expect(again.results.every((result) => result.status === "already-applied")).toBe(true);
    });

    it("loads the vector and citext extensions and both app roles", async () => {
      const { harness } = access();
      const extensions = await runRows<{ extname: string }>(
        harness.admin,
        `SELECT extname FROM pg_extension WHERE extname IN ('vector', 'citext') ORDER BY extname`,
      );
      expect(extensions.map((row) => row.extname)).toEqual(["citext", "vector"]);
      const roles = await runRows<{ rolname: string }>(
        harness.admin,
        `SELECT rolname FROM pg_roles WHERE rolname IN ('aporia_app', 'aporia_eraser') ORDER BY rolname`,
      );
      expect(roles.map((row) => row.rolname)).toEqual(["aporia_app", "aporia_eraser"]);
    });
  });
};

const registerRlsTests: RegisterGroup = (access: Access) => {
  describe("row-level security through withUserScope", () => {
    it("shows a tenant only its own rows", async () => {
      const { harness } = access();
      const alice = randomUUID();
      const bob = randomUUID();
      await runRows(
        harness.admin,
        `INSERT INTO project.projects (owner_id, mode, title) VALUES ($1, 'learn', 'alice'), ($2, 'learn', 'bob')`,
        [alice, bob],
      );
      const visible = await withUserScope(harness.app.orm, alice, (tx) =>
        executeRows<{ owner_id: string; title: string }>(
          tx,
          sql`SELECT owner_id, title FROM project.projects WHERE owner_id IN (${alice}, ${bob})`,
        ),
      );
      expect(visible).toEqual([{ owner_id: alice, title: "alice" }]);
    });

    it("refuses to insert a row owned by another tenant", async () => {
      const { harness } = access();
      const text = await rejectionText(
        withUserScope(harness.app.orm, randomUUID(), (tx) =>
          tx.execute(
            sql`INSERT INTO project.projects (owner_id, mode, title) VALUES (${randomUUID()}, 'learn', 'sneaky')`,
          ),
        ),
      );
      expect(text).toMatch(/row-level security/);
    });

    it("returns no rows when no user is scoped", async () => {
      const { harness } = access();
      const rows = await runAsAppRole<{ n: number }>(
        harness.app,
        `SELECT count(*)::int AS n FROM project.projects`,
      );
      expect(rows[0]?.n).toBe(0);
    });
  });
};

const registerSearchTests: RegisterGroup = (access: Access) => {
  describe("search", () => {
    it("matches a generated tsvector column under RLS", async () => {
      const { harness } = access();
      const owner = randomUUID();
      const documentId = await insertId(
        harness.admin,
        `INSERT INTO materials.documents (owner_id, title, kind, origin, mime, size_bytes, sha256, blob_key, status)
         VALUES ($1, 'Optics', 'text', 'upload', 'text/plain', 12, $2, $3, 'ready') RETURNING id`,
        [owner, "a".repeat(64), randomUUID()],
      );
      await runRows(
        harness.admin,
        `INSERT INTO materials.chunks (document_id, owner_id, ordinal, kind, content,
           embedding_key_version, embedding_ciphertext, embedding_model)
         VALUES ($1, $2, 0, 'text', 'Los fotones viajan a la velocidad de la luz', 1, 'ct', 'parity'),
                ($1, $2, 1, 'text', 'La entropia nunca disminuye', 1, 'ct', 'parity')`,
        [documentId, owner],
      );
      const hits = await runAsAppRole<{ ordinal: number }>(
        harness.app,
        `SELECT ordinal FROM materials.chunks WHERE tsv @@ plainto_tsquery('simple', $1) ORDER BY ordinal`,
        ["fotones"],
        { userId: owner },
      );
      expect(hits.map((row) => row.ordinal)).toEqual([0]);
    });
  });
};

async function insertSpan(
  driver: DbDriver,
  documentId: string,
  position: number,
  components: Readonly<Record<number, number>>,
): Promise<void> {
  await runRows(
    driver,
    `INSERT INTO knowledge.source_spans (document_id, content, position, embedding) VALUES ($1, $2, $3, $4::vector)`,
    [documentId, `span ${String(position)}`, position, sparseVector(components)],
  );
}

// Plans and ranks as the tenant, with the query vector bound as a parameter in both statements.
async function rankSpans(
  driver: DbDriver,
  userId: string,
  query: string,
): Promise<{ plan: string; positions: number[] }> {
  return driver.transactionScript(async (run) => {
    await run.exec("SET LOCAL ROLE aporia_app");
    await run.rows(
      "SELECT set_config('app.user_id', $1, true), set_config('app.learner_id', '', true)",
      [userId],
    );
    await run.exec("SET LOCAL enable_seqscan = off");
    // Approximate search filters after the index returns ef_search candidates; a shared database needs more headroom.
    await run.exec("SET LOCAL hnsw.ef_search = 200");
    const plan = await run.rows(`EXPLAIN ${NEAREST_SPANS}`, [query]);
    const rows = await run.rows(NEAREST_SPANS, [query]);
    return {
      plan: plan.map((row) => String(row["QUERY PLAN"])).join("\n"),
      positions: rows.map((row) => Number(row.position)),
    };
  });
}

const registerPgvectorTests: RegisterGroup = (access: Access) => {
  describe("pgvector", () => {
    it("ranks spans by cosine distance through the HNSW index and hides another tenant's spans", async () => {
      const { harness } = access();
      const alice = randomUUID();
      const bob = randomUUID();
      const aliceDocument = await insertId(
        harness.admin,
        `INSERT INTO knowledge.source_documents (owner_id, title, kind, status) VALUES ($1, 'alice', 'text', 'ready') RETURNING id`,
        [alice],
      );
      const bobDocument = await insertId(
        harness.admin,
        `INSERT INTO knowledge.source_documents (owner_id, title, kind, status) VALUES ($1, 'bob', 'text', 'ready') RETURNING id`,
        [bob],
      );
      await insertSpan(harness.admin, aliceDocument, 0, { 0: 1 });
      await insertSpan(harness.admin, aliceDocument, 1, { 1: 1 });
      await insertSpan(harness.admin, aliceDocument, 2, { 2: 1 });
      // Bob's span points exactly at the query: if RLS leaked it, it would rank first.
      await insertSpan(harness.admin, bobDocument, 9, { 1: 1, 2: 0.1 });

      const ranking = await rankSpans(harness.app, alice, sparseVector({ 1: 1, 2: 0.1 }));
      expect(ranking.plan).toContain("source_spans_embedding_hnsw_idx");
      expect(ranking.positions).toEqual([1, 2, 0]);
    });
  });
};

const registerClaimTests: RegisterGroup = (access: Access) => {
  describe("job claims", () => {
    it("claims each queued job once and skips it while its lease holds", async () => {
      const { harness } = access();
      const owner = randomUUID();
      const kind = `parity.${randomUUID()}`;
      await runRows(
        harness.admin,
        `INSERT INTO interaction.jobs (kind, owner_id, status, run_at)
         VALUES ($1, $2, 'queued', now() - interval '1 minute'), ($1, $2, 'queued', now() - interval '1 minute')`,
        [kind, owner],
      );
      const claim = (worker: string) =>
        runAsAppRole<{ status: string; attempt: number; locked_by: string }>(
          harness.app,
          `SELECT j.status, j.attempt, j.locked_by FROM interaction.claim_jobs($1::text[], $2, $3, 60000, 10) AS j`,
          [[kind], worker, new Date().toISOString()],
        );
      const first = await claim("worker-1");
      expect(first).toHaveLength(2);
      expect(first.every((row) => row.status === "running" && row.attempt === 1)).toBe(true);
      expect(first.every((row) => row.locked_by === "worker-1")).toBe(true);
      expect(await claim("worker-2")).toHaveLength(0);
    });
  });
};

const registerEraseTests: RegisterGroup = (access: Access) => {
  describe("privacy erase", () => {
    it("rejects UPDATE on append-only moments for the app role", async () => {
      const { harness } = access();
      const trail = await seedTrail(harness.admin);
      const text = await rejectionText(
        withLearnerScope(harness.app.orm, trail.learnerId, (tx) =>
          tx.execute(
            sql`UPDATE interaction.moments SET title = 'changed' WHERE thread_id = ${trail.threadId}`,
          ),
        ),
      );
      expect(text).toMatch(/append-only/);
    });

    it("erases only the scoped learner's moments and events through the definer function", async () => {
      const { harness } = access();
      const target = await seedTrail(harness.admin);
      const bystander = await seedTrail(harness.admin);
      const erased = await withLearnerScope(harness.app.orm, target.learnerId, (tx) =>
        executeRows<{ n: string | number }>(
          tx,
          sql`SELECT security.erase_learner_append_only(${target.learnerId}::uuid) AS n`,
        ),
      );
      // Each trail holds 1 moment and 2 events; the function returns moments removed plus events removed.
      expect(Number(erased[0]?.n)).toBe(3);
      expect(await countWhere(harness.admin, MOMENTS_OF_THREAD, target.threadId)).toBe(0);
      expect(await countWhere(harness.admin, EVENTS_OF_SESSION, target.sessionId)).toBe(0);
      expect(await countWhere(harness.admin, MOMENTS_OF_THREAD, bystander.threadId)).toBe(1);
      expect(await countWhere(harness.admin, EVENTS_OF_SESSION, bystander.sessionId)).toBe(2);
      const thread = await runRows<{ last_moment_id: string | null }>(
        harness.admin,
        `SELECT last_moment_id FROM interaction.threads WHERE id = $1`,
        [target.threadId],
      );
      expect(thread[0]?.last_moment_id).toBeNull();
    });

    it("refuses to erase a learner outside the caller's scope", async () => {
      const { harness } = access();
      const trail = await seedTrail(harness.admin);
      const text = await rejectionText(
        withLearnerScope(harness.app.orm, trail.learnerId, (tx) =>
          tx.execute(sql`SELECT security.erase_learner_append_only(${randomUUID()}::uuid)`),
        ),
      );
      expect(text).toMatch(/caller learner scope does not match/);
    });
  });
};

const registerTypeTests: RegisterGroup = (access: Access) => {
  describe("type mapping from raw SQL", () => {
    it("maps int8, vector, jsonb, bytea, citext and timestamptz", async () => {
      const { harness } = access();
      const [row] = await harness.admin.execute(TYPE_PROBE);
      if (row === undefined) throw new Error("type probe returned no row");
      // Known difference: int8 is a bigint on PGlite and a string on postgres-js. Repositories must not depend on it;
      // typed drizzle columns map the value to a JS type. Raw SQL returns timestamptz as a string on both drivers.
      expect(row.n).toBe(harness.kind === "pglite" ? 9007199254740993n : "9007199254740993");
      expect(row.v).toBe("[1,2,3]");
      expect(row.j).toEqual({ a: 1 });
      expect(Array.from(row.b as Uint8Array)).toEqual([1, 2]);
      expect(row.c).toBe("Ab@x.io");
      expect(typeof row.ts).toBe("string");
    });
  });
};

const PARITY_GROUPS: readonly RegisterGroup[] = [
  registerMigrationTests,
  registerRlsTests,
  registerSearchTests,
  registerPgvectorTests,
  registerClaimTests,
  registerEraseTests,
  registerTypeTests,
];

for (const target of [pgliteTarget, postgresTarget()]) {
  describeDriver(target, PARITY_GROUPS);
}
