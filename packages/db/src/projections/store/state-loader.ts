import { and, desc, eq, isNotNull, lte, ne, sql } from "drizzle-orm";
import type { AporiaTx } from "../../repositories/_shared/scope";
import { graphMastery } from "../../schema/graph/mastery";
import { sessions } from "../../schema/interaction/sessions";
import { contractScope } from "../../schema/knowledge/contract_scope";
import { prereqClosure } from "../../schema/knowledge/prereq_closure";
import { readString } from "../payload";
import type {
  KnId,
  LoadPlan,
  MasteryRow,
  ProjectableEvent,
  ProjectionContext,
  ScopeEntry,
} from "../types";
import { anyOf, groupBy, toMasteryRow } from "./rows";
import { executeRows } from "../../driver/result";

const DUE_BATCH = 100;

async function dueKnIds(tx: AporiaTx, event: ProjectableEvent): Promise<KnId[]> {
  const now = new Date(readString(event.payload, "now") ?? event.ts);
  const rows = await tx
    .select({ knId: graphMastery.knId })
    .from(graphMastery)
    .where(
      and(
        eq(graphMastery.learnerId, event.learnerId),
        isNotNull(graphMastery.nextReviewAt),
        lte(graphMastery.nextReviewAt, Number.isNaN(now.getTime()) ? event.ts : now),
        ne(graphMastery.state, "needs_review"),
      ),
    )
    .orderBy(graphMastery.nextReviewAt)
    .limit(DUE_BATCH);
  return rows.map((row) => row.knId);
}

// Closure rows at depth 1 are the direct edges; both lookups are single index range scans.
async function directEdges(
  tx: AporiaTx,
  column: "ancestor" | "descendant",
  ids: readonly KnId[],
): Promise<Map<KnId, KnId[]>> {
  const where = anyOf(prereqClosure[column], ids);
  if (where === undefined) {
    return new Map();
  }
  const rows = await tx
    .select({ ancestor: prereqClosure.ancestor, descendant: prereqClosure.descendant })
    .from(prereqClosure)
    .where(and(where, eq(prereqClosure.depth, 1)));
  return groupBy(
    rows.map((row): readonly [KnId, KnId] =>
      column === "ancestor" ? [row.ancestor, row.descendant] : [row.descendant, row.ancestor],
    ),
  );
}

async function masteryFor(
  tx: AporiaTx,
  learnerId: string,
  ids: readonly KnId[],
): Promise<Map<KnId, MasteryRow>> {
  const where = anyOf(graphMastery.knId, ids);
  if (where === undefined) {
    return new Map();
  }
  const rows = await tx
    .select()
    .from(graphMastery)
    .where(and(eq(graphMastery.learnerId, learnerId), where));
  return new Map(rows.map((row) => [row.knId, toMasteryRow(row)]));
}

async function contractOf(tx: AporiaTx, sessionId: string): Promise<string | null> {
  const rows = await tx
    .select({ contractId: sessions.contractId })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .limit(1);
  return rows[0]?.contractId ?? null;
}

async function scopeFor(
  tx: AporiaTx,
  contractId: string | null,
  ids: readonly KnId[],
): Promise<{ scope: Map<KnId, ScopeEntry>; maxUnlocks: number }> {
  const where = anyOf(contractScope.knId, ids);
  if (contractId === null || where === undefined) {
    return { scope: new Map(), maxUnlocks: 0 };
  }
  const rows = await tx
    .select()
    .from(contractScope)
    .where(and(eq(contractScope.contractId, contractId), where));
  const top = await tx
    .select({ unlocks: contractScope.unlocks })
    .from(contractScope)
    .where(eq(contractScope.contractId, contractId))
    .orderBy(desc(contractScope.unlocks))
    .limit(1);
  const scope = new Map(
    rows.map((row) => [
      row.knId,
      { authorOrder: row.authorOrder, mandatory: row.mandatory, unlocks: row.unlocks },
    ]),
  );
  return { scope, maxUnlocks: top[0]?.unlocks ?? 0 };
}

// Concepts with prior evidence in this thread; uses the (learner, thread) index and the kn_ids GIN index.
async function threadKnIds(
  tx: AporiaTx,
  event: ProjectableEvent,
  ids: readonly KnId[],
): Promise<Set<KnId>> {
  if (event.threadId === null || ids.length === 0) {
    return new Set();
  }
  const list = sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  const rows = await executeRows<{ kn_id: string }>(
    tx,
    sql`
    SELECT DISTINCT k AS kn_id
    FROM learner.assessment_evidence e, unnest(e.kn_ids) AS k
    WHERE e.learner_id = ${event.learnerId} AND e.thread_id = ${event.threadId}
      AND e.kn_ids && ARRAY[${list}]::uuid[] AND k = ANY(ARRAY[${list}]::uuid[])`,
  );
  return new Set(rows.map((row) => row.kn_id));
}

const unique = (ids: readonly KnId[]): KnId[] => [...new Set(ids)];

// Loads exactly what the handler asked for: touched concepts, their direct dependents, the dependents'
// direct prerequisites, and the matching mastery/scope rows. No query scales with graph size.
export async function loadContext(
  tx: AporiaTx,
  event: ProjectableEvent,
  plan: LoadPlan,
): Promise<ProjectionContext> {
  const due = plan.due ? await dueKnIds(tx, event) : [];
  const touched = unique([...plan.knIds, ...due]);
  const dependents = plan.withDependents
    ? await directEdges(tx, "ancestor", touched)
    : new Map<KnId, KnId[]>();
  const affected = unique([...touched, ...[...dependents.values()].flat()]);
  const prereqs = await directEdges(tx, "descendant", affected);
  const everything = unique([...affected, ...[...prereqs.values()].flat()]);
  const contractId = await contractOf(tx, event.sessionId);
  const [mastery, scoped, threadKns] = await Promise.all([
    masteryFor(tx, event.learnerId, everything),
    scopeFor(tx, contractId, affected),
    threadKnIds(tx, event, affected),
  ]);
  return {
    event,
    mastery,
    dependents,
    prereqs,
    contractId,
    scope: scoped.scope,
    maxUnlocks: scoped.maxUnlocks,
    threadKns,
    due,
  };
}
