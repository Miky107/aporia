import { type SQL, sql } from "drizzle-orm";
import type { MisconceptionRow, OpenHold } from "@aporia/graph";
import type { AporiaTx } from "../repositories/_shared/scope";
import { executeRows } from "../driver/result";

type HoldRow = {
  readonly hold_id: string;
  readonly misconception_id: string;
  readonly concept_id: string;
  readonly confidence: number | null;
  readonly opened_at: Date;
};

// A `holds` edge ends at the shared misconception; `misconception_of` leads to its concept (R-10 section 2.5).
// The open-holds read is served by graph_edges_learner_kind_valid_open_idx (migration 0006); the joins use
// knowledge_edges_from_type_idx.
const HOLDS = sql`
  FROM graph.edges e
  JOIN knowledge.knowledge_edges mo ON mo.from_id = e.to_kn_id AND mo.type = 'misconception_of' AND mo.t_invalid IS NULL
  WHERE e.kind = 'holds' AND e.t_invalid IS NULL`;

export async function openMisconceptionRows(
  tx: AporiaTx,
  learnerId: string,
  k: number,
): Promise<MisconceptionRow[]> {
  const rows = await executeRows<{
    misconception_id: string;
    concept_id: string;
    confidence: number | null;
    repaired_by: string[] | null;
  }>(
    tx,
    sql`
    SELECT e.to_kn_id AS misconception_id, mo.to_id AS concept_id, e.confidence,
      (SELECT array_agg(rb.to_id ORDER BY rb.to_id) FROM knowledge.knowledge_edges rb
        WHERE rb.from_id = e.to_kn_id AND rb.type = 'repaired_by' AND rb.t_invalid IS NULL) AS repaired_by
    ${HOLDS} AND e.learner_id = ${learnerId}
    ORDER BY e.t_valid DESC, e.id LIMIT ${k}`,
  );
  return rows.map((row) => ({
    misconceptionId: row.misconception_id,
    conceptId: row.concept_id,
    confidence: row.confidence ?? 0,
    repairedBy: row.repaired_by ?? [],
  }));
}

const idList = (ids: readonly string[]): SQL =>
  sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );

// Open holds on the given concepts, with the distinct kinds of consistent evidence on the concept since the hold
// opened (the representations the repair rule counts). Two queries, independent of graph size.
export async function openHoldsOn(
  tx: AporiaTx,
  learnerId: string,
  conceptIds: readonly string[],
): Promise<OpenHold[]> {
  if (conceptIds.length === 0) {
    return [];
  }
  const holds = await executeRows<HoldRow>(
    tx,
    sql`
    SELECT e.id AS hold_id, e.to_kn_id AS misconception_id, mo.to_id AS concept_id, e.confidence, e.t_valid AS opened_at
    ${HOLDS} AND e.learner_id = ${learnerId} AND mo.to_id = ANY(ARRAY[${idList(conceptIds)}])`,
  );
  if (holds.length === 0) {
    return [];
  }
  const evidence = await executeRows<{ concept_id: string; kind: string; created_at: Date }>(
    tx,
    sql`
    SELECT k AS concept_id, e.kind, e.created_at
    FROM learner.assessment_evidence e, unnest(e.kn_ids) AS k
    WHERE e.learner_id = ${learnerId} AND e.outcome = 'consistent'
      AND e.kn_ids && ARRAY[${idList(holds.map((hold) => hold.concept_id))}]::uuid[]
      AND e.created_at >= ${new Date(Math.min(...holds.map((hold) => new Date(hold.opened_at).getTime()))).toISOString()}::timestamptz`,
  );
  return holds.map((hold): OpenHold => {
    const opened = new Date(hold.opened_at);
    const kinds = evidence
      .filter((row) => row.concept_id === hold.concept_id && new Date(row.created_at) >= opened)
      .map((row) => row.kind);
    return {
      holdId: hold.hold_id,
      misconceptionId: hold.misconception_id,
      conceptId: hold.concept_id,
      confidence: hold.confidence ?? 0,
      openedAt: opened,
      representations: [...new Set(kinds)],
    };
  });
}
