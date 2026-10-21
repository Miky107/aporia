import { type SQL, and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { open } from "../../../crypto/envelope";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { learnerNodes } from "../../../schema/graph/nodes";
import { firstOrNull } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import type {
  GraphRepository,
  LearnerEdge,
  LearnerNode,
  NodePage,
  NodeQuery,
} from "../../ports/graph-repository";
import { executeRows } from "../../../driver/result";

type NodeRow = typeof learnerNodes.$inferSelect;

const DEFAULT_PAGE = 50;
const MAX_PAGE = 100;
const DEFAULT_DEPTH = 2;
const MAX_DEPTH = 3;
const DEFAULT_EDGES = 100;
const MAX_EDGES = 200;

const clamp = (value: number | undefined, fallback: number, max: number): number =>
  Math.min(max, Math.max(1, Math.trunc(value ?? fallback)));

async function toNode(row: NodeRow, cipher: FieldCipher): Promise<LearnerNode> {
  return {
    id: row.id,
    threadId: row.threadId,
    kind: row.kind,
    title: row.title,
    body: await open(cipher, row.learnerId, row.body),
    origin: row.origin,
    confidence: row.confidence,
    sourceEventId: row.sourceEventId,
    aiInvocationId: row.aiInvocationId,
    tValid: row.tValid,
    tInvalid: row.tInvalid,
    recordedAt: row.recordedAt,
  };
}

function nodeFilters(learnerId: string, query: NodeQuery): SQL[] {
  const filters: SQL[] = [eq(learnerNodes.learnerId, learnerId), isNull(learnerNodes.tInvalid)];
  if (query.kind !== undefined) {
    filters.push(eq(learnerNodes.kind, query.kind));
  }
  if (query.threadId !== undefined) {
    filters.push(eq(learnerNodes.threadId, query.threadId));
  }
  if (query.after !== undefined) {
    const { recordedAt, id } = query.after;
    const older = or(
      lt(learnerNodes.recordedAt, recordedAt),
      and(eq(learnerNodes.recordedAt, recordedAt), lt(learnerNodes.id, id)),
    );
    if (older !== undefined) {
      filters.push(older);
    }
  }
  return filters;
}

interface EdgeRow extends Record<string, unknown> {
  id: string;
  kind: string;
  from_id: string;
  to_id: string | null;
  to_kn_id: string | null;
  weight: number | null;
  polarity: string | null;
  depth: number;
}

// Outward BFS-like walk from one root. Depth is capped, visited nodes are tracked in `path`, and the
// outer LIMIT bounds the result, so cost depends on the neighbourhood, never on graph size.
interface WalkSpec {
  readonly learnerId: string;
  readonly nodeId: string;
  readonly depth: number;
  readonly kinds: readonly string[] | undefined;
  readonly limit: number;
}

function neighborsQuery({ learnerId, nodeId, depth, kinds, limit }: WalkSpec): SQL {
  const kindFilter =
    kinds === undefined || kinds.length === 0
      ? sql`TRUE`
      : sql`e.kind IN (${sql.join(
          kinds.map((kind) => sql`${kind}`),
          sql`, `,
        )})`;
  return sql`
    WITH RECURSIVE walk(id, kind, from_id, to_id, to_kn_id, weight, polarity, depth, path) AS (
      SELECT e.id, e.kind, e.from_id, e.to_id, e.to_kn_id, e.weight, e.polarity, 1, ARRAY[e.from_id, e.to_id]
      FROM graph.edges e
      WHERE e.learner_id = ${learnerId} AND e.from_id = ${nodeId} AND e.t_invalid IS NULL AND e.to_id IS NOT NULL AND ${kindFilter}
      UNION ALL
      SELECT e.id, e.kind, e.from_id, e.to_id, e.to_kn_id, e.weight, e.polarity, w.depth + 1, w.path || e.to_id
      FROM walk w
      JOIN graph.edges e ON e.learner_id = ${learnerId} AND e.from_id = w.to_id AND e.t_invalid IS NULL
        AND e.to_id IS NOT NULL AND ${kindFilter}
      WHERE w.depth < ${depth} AND NOT e.to_id = ANY(w.path)
    )
    SELECT id, kind, from_id, to_id, to_kn_id, weight, polarity, depth FROM walk ORDER BY depth, id LIMIT ${limit}`;
}

export function createDrizzleGraphRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): GraphRepository {
  return {
    findNode: (learnerId, nodeId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(learnerNodes)
          .where(and(eq(learnerNodes.learnerId, learnerId), eq(learnerNodes.id, nodeId)))
          .limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toNode(row, cipher);
      }),

    listNodes: (learnerId, query = {}) =>
      withLearnerScope(db, learnerId, async (tx): Promise<NodePage> => {
        const limit = clamp(query.limit, DEFAULT_PAGE, MAX_PAGE);
        const rows = await tx
          .select()
          .from(learnerNodes)
          .where(and(...nodeFilters(learnerId, query)))
          .orderBy(desc(learnerNodes.recordedAt), desc(learnerNodes.id))
          .limit(limit + 1);
        const page = rows.slice(0, limit);
        const last = page.at(-1);
        return {
          items: await Promise.all(page.map((row) => toNode(row, cipher))),
          next:
            rows.length > limit && last !== undefined
              ? { recordedAt: last.recordedAt, id: last.id }
              : null,
        };
      }),

    neighbors: (learnerId, query) =>
      withLearnerScope(db, learnerId, async (tx): Promise<LearnerEdge[]> => {
        const depth = clamp(query.depth, DEFAULT_DEPTH, MAX_DEPTH);
        const limit = clamp(query.limit, DEFAULT_EDGES, MAX_EDGES);
        const rows = await executeRows<EdgeRow>(
          tx,
          neighborsQuery({ learnerId, nodeId: query.nodeId, depth, kinds: query.kinds, limit }),
        );
        return rows.map((row) => ({
          id: row.id,
          kind: row.kind,
          fromId: row.from_id,
          toId: row.to_id,
          toKnId: row.to_kn_id,
          weight: row.weight,
          polarity: row.polarity,
          depth: row.depth,
        }));
      }),
  };
}
