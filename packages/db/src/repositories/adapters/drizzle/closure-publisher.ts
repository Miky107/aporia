import { eq, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { contractScope } from "../../../schema/knowledge/contract_scope";
import { curriculumVersions } from "../../../schema/knowledge/curriculum_versions";
import type { AporiaTx } from "../../_shared/scope";
import { requireRow } from "../../_shared/rows";
import { rowCountOf } from "../../../driver/result";

export interface ScopeSpec {
  readonly contractId: string;
  // Concepts in author order; position in the array is author_order.
  readonly entries: readonly { readonly knId: string; readonly mandatory: boolean }[];
}

export interface PublishRequest {
  readonly note?: string;
  readonly scopes?: readonly ScopeSpec[];
}

export interface PublishResult {
  readonly version: number;
  readonly closureRows: number;
}

// Offline job (R-10 section 3.2): runs with a privileged role, never as aporia_app, which has no write
// access to the shared closure and scope tables. The only recursive query in the system lives here.
export interface ClosurePublisher {
  publish(request?: PublishRequest): Promise<PublishResult>;
}

const MAX_CLOSURE_DEPTH = 6;

// from = dependent, to = requirement: `descendant` depends on `ancestor`, depth hops away.
async function rebuildClosure(tx: AporiaTx, version: number): Promise<number> {
  await tx.execute(sql`DELETE FROM knowledge.prereq_closure`);
  const rows = await tx.execute(sql`
    INSERT INTO knowledge.prereq_closure (descendant, ancestor, depth, version)
    WITH RECURSIVE c(descendant, ancestor, depth, path) AS (
      SELECT e.from_id, e.to_id, 1, ARRAY[e.from_id, e.to_id]
      FROM knowledge.knowledge_edges e WHERE e.type = 'prerequisite' AND e.t_invalid IS NULL
      UNION ALL
      SELECT c.descendant, e.to_id, c.depth + 1, c.path || e.to_id
      FROM c JOIN knowledge.knowledge_edges e
        ON e.from_id = c.ancestor AND e.type = 'prerequisite' AND e.t_invalid IS NULL
      WHERE c.depth < ${MAX_CLOSURE_DEPTH} AND NOT e.to_id = ANY(c.path)
    )
    SELECT descendant, ancestor, min(depth)::smallint, ${version} FROM c GROUP BY descendant, ancestor`);
  return rowCountOf(rows);
}

async function writeScope(tx: AporiaTx, scope: ScopeSpec, version: number): Promise<void> {
  await tx.delete(contractScope).where(eq(contractScope.contractId, scope.contractId));
  if (scope.entries.length === 0) {
    return;
  }
  await tx.insert(contractScope).values(
    scope.entries.map((entry, index) => ({
      contractId: scope.contractId,
      knId: entry.knId,
      authorOrder: index,
      mandatory: entry.mandatory,
      version,
    })),
  );
  // unlocks = direct dependents that are also in this scope; precomputed so scoring never counts edges.
  await tx.execute(sql`
    UPDATE knowledge.contract_scope s SET unlocks = (
      SELECT count(*) FROM knowledge.prereq_closure c
      WHERE c.ancestor = s.kn_id AND c.depth = 1
        AND c.descendant IN (SELECT kn_id FROM knowledge.contract_scope WHERE contract_id = s.contract_id))
    WHERE s.contract_id = ${scope.contractId}`);
}

const CLOSURE_LOCK_KEY = 7_310_001;

export function createClosurePublisher(admin: AporiaDriverDb): ClosurePublisher {
  return {
    publish: (request = {}) =>
      admin.transaction(async (tx) => {
        // Serializes concurrent publishers: the closure is deleted and rebuilt as a whole.
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${CLOSURE_LOCK_KEY})`);
        const created = await tx
          .insert(curriculumVersions)
          .values({ note: request.note ?? null })
          .returning({ version: curriculumVersions.version });
        const { version } = requireRow(created, "curriculum version");
        const closureRows = await rebuildClosure(tx, version);
        for (const scope of request.scopes ?? []) {
          await writeScope(tx, scope, version);
        }
        return { version, closureRows };
      }),
  };
}
