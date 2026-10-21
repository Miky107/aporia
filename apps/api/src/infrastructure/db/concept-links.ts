import { type AporiaDriverDb, events, learnerConceptLinks, learnerNodes } from "@aporia/db";
import { and, asc, desc, eq, ilike, isNotNull, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { decodeCursor, encodeCursor, type Page, type PageRequest } from "../../domain/cursor.js";
import { invalid } from "../../domain/errors.js";
import type {
  ConceptEmbedding,
  ConceptHit,
  ConceptLink,
  ConceptLinkStore,
  LinkOrigin,
  LinkRelation,
  LinkStatus,
  TitledConceptLink,
} from "../../ports/concept-links.js";
import type { Directory } from "./directory.js";
import { withLearnerScope, type LearnerTx } from "./learner-scope.js";
import { isUuid } from "./moment-mapping.js";

interface ConceptLinkDeps {
  readonly db: AporiaDriverDb;
  readonly directory: Directory;
}

/** The two concept nodes a link joins. Both are foreign keys, so a left join only guards a node that has been removed. */
const fromNode = alias(learnerNodes, "from_node");
const toNode = alias(learnerNodes, "to_node");

/** The link columns plus the session of the suggesting event (the links table itself has no session column). */
const linkColumns = {
  id: learnerConceptLinks.id,
  sessionId: events.sessionId,
  nodeAId: learnerConceptLinks.nodeAId,
  nodeBId: learnerConceptLinks.nodeBId,
  relation: learnerConceptLinks.relation,
  mapping: learnerConceptLinks.mapping,
  status: learnerConceptLinks.status,
  score: learnerConceptLinks.score,
  origin: learnerConceptLinks.origin,
  suggestedEventId: learnerConceptLinks.suggestedEventId,
  decidedEventId: learnerConceptLinks.decidedEventId,
  recordedAt: learnerConceptLinks.recordedAt,
  decidedAt: learnerConceptLinks.decidedAt,
  fromTitle: fromNode.title,
  toTitle: toNode.title,
};

interface LinkRow {
  readonly id: string;
  readonly sessionId: string;
  readonly nodeAId: string;
  readonly nodeBId: string;
  readonly relation: string;
  readonly mapping: string | null;
  readonly status: string;
  readonly score: number | null;
  readonly origin: string;
  readonly suggestedEventId: string;
  readonly decidedEventId: string | null;
  readonly recordedAt: Date;
  readonly decidedAt: Date | null;
  readonly fromTitle: string | null;
  readonly toTitle: string | null;
}

interface EmbeddingRow {
  readonly conceptId: string;
  readonly threadId: string | null;
  readonly embedding: readonly number[] | null;
}

// Keyset order is (recordedAt, id) newest first, truncated to milliseconds to match the cursor precision.
const millis = sql`date_trunc('milliseconds', ${learnerConceptLinks.recordedAt})`;

function toLink(row: LinkRow): TitledConceptLink {
  return {
    id: row.id,
    sessionId: row.sessionId,
    nodeAId: row.nodeAId,
    nodeBId: row.nodeBId,
    relation: row.relation as LinkRelation,
    mapping: row.mapping,
    status: row.status as LinkStatus,
    score: row.score,
    origin: row.origin as LinkOrigin,
    suggestedEventId: row.suggestedEventId,
    decidedEventId: row.decidedEventId,
    recordedAt: row.recordedAt,
    decidedAt: row.decidedAt,
    fromTitle: row.fromTitle,
    toTitle: row.toTitle,
  };
}

function toEmbedding(row: EmbeddingRow): ConceptEmbedding | null {
  if (row.embedding === null) return null;
  const threadIds = row.threadId === null ? [] : [row.threadId];
  return { conceptId: row.conceptId, threadIds, vector: row.embedding };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** The rows of one owner's concepts that are still valid (concept nodes are keyed by kind). */
function currentConcepts(ownerId: string): SQL | undefined {
  return and(
    eq(learnerNodes.learnerId, ownerId),
    eq(learnerNodes.kind, "concept"),
    isNull(learnerNodes.tInvalid),
  );
}

function linkSelect(tx: LearnerTx, where: SQL | undefined) {
  return tx
    .select(linkColumns)
    .from(learnerConceptLinks)
    .innerJoin(events, eq(events.id, learnerConceptLinks.suggestedEventId))
    .leftJoin(
      fromNode,
      and(
        eq(fromNode.learnerId, learnerConceptLinks.learnerId),
        eq(fromNode.id, learnerConceptLinks.nodeAId),
      ),
    )
    .leftJoin(
      toNode,
      and(
        eq(toNode.learnerId, learnerConceptLinks.learnerId),
        eq(toNode.id, learnerConceptLinks.nodeBId),
      ),
    )
    .where(where)
    .orderBy(desc(millis), desc(learnerConceptLinks.id));
}

/** The keyset condition that keeps the rows after the cursor (newest first). */
function afterCursor(cursor: string | null): SQL | undefined {
  if (cursor === null) return undefined;
  const after = decodeCursor(cursor);
  if (!isUuid(after.id)) throw invalid("cursor is malformed");
  return sql`(${millis}, ${learnerConceptLinks.id}) < (${after.createdAt.toISOString()}::timestamptz, ${after.id}::uuid)`;
}

function rememberSessions(
  directory: Directory,
  ownerId: string,
  links: readonly ConceptLink[],
): void {
  for (const link of links) directory.rememberSession(link.sessionId, ownerId);
}

/** What a link page keeps: one status (null for every status) and, optionally, the links suggested in one thread. */
interface LinkFilter {
  readonly status: LinkStatus | null;
  readonly threadId: string | undefined;
}

/** The thread of a link is the thread of its suggesting event, which the link query already joins. */
function threadOf(threadId: string | undefined): SQL | undefined {
  return threadId === undefined ? undefined : eq(events.threadId, threadId);
}

/** One keyset page of the owner's links, newest first, optionally filtered by status and thread. */
async function listLinksPage(
  { db, directory }: ConceptLinkDeps,
  ownerId: string,
  filter: LinkFilter,
  request: PageRequest,
): Promise<Page<TitledConceptLink>> {
  const where = and(
    eq(learnerConceptLinks.learnerId, ownerId),
    filter.status === null ? undefined : eq(learnerConceptLinks.status, filter.status),
    threadOf(filter.threadId),
    afterCursor(request.cursor),
  );
  const rows = await withLearnerScope(db, ownerId, (tx) =>
    linkSelect(tx, where).limit(request.limit + 1),
  );
  const items = rows.slice(0, request.limit).map(toLink);
  rememberSessions(directory, ownerId, items);
  const last = items.at(-1);
  const nextCursor =
    rows.length > request.limit && last !== undefined
      ? encodeCursor({ createdAt: last.recordedAt, id: last.id })
      : null;
  return { items, nextCursor };
}

async function getLinkRow(
  { db, directory }: ConceptLinkDeps,
  ownerId: string,
  linkId: string,
): Promise<TitledConceptLink | null> {
  if (!isUuid(linkId)) return null;
  const where = and(eq(learnerConceptLinks.learnerId, ownerId), eq(learnerConceptLinks.id, linkId));
  const [row] = await withLearnerScope(db, ownerId, (tx) => linkSelect(tx, where).limit(1));
  if (row === undefined) return null;
  const link = toLink(row);
  rememberSessions(directory, ownerId, [link]);
  return link;
}

/**
 * Concept links and the suggestion reads, on the learner's RLS scope. Reads record each link's session in the
 * directory, so decisions can be recorded after a restart (the directory is rebuilt by reads, not by startup).
 */
export function createDbConceptLinkStore({ db, directory }: ConceptLinkDeps): ConceptLinkStore {
  return {
    listLinks: (ownerId, status, request, threadId) =>
      listLinksPage({ db, directory }, ownerId, { status, threadId }, request),
    getLink: (ownerId, linkId) => getLinkRow({ db, directory }, ownerId, linkId),
    searchConcepts: async (ownerId, query, limit): Promise<readonly ConceptHit[]> => {
      const pattern = `%${escapeLike(query)}%`;
      return withLearnerScope(db, ownerId, (tx) =>
        tx
          .select({ conceptId: learnerNodes.id, title: learnerNodes.title })
          .from(learnerNodes)
          .where(and(currentConcepts(ownerId), ilike(learnerNodes.title, pattern)))
          .orderBy(asc(learnerNodes.title), asc(learnerNodes.id))
          .limit(limit),
      );
    },
    conceptEmbedding: async (ownerId, conceptId) => {
      if (!isUuid(conceptId)) return null;
      const where = and(
        currentConcepts(ownerId),
        eq(learnerNodes.id, conceptId),
        isNotNull(learnerNodes.embedding),
      );
      const [row] = await withLearnerScope(db, ownerId, (tx) =>
        embeddingSelect(tx, where).limit(1),
      );
      return row === undefined ? null : toEmbedding(row);
    },
    candidateEmbeddings: async (ownerId, conceptId) => {
      const exclude = isUuid(conceptId) ? ne(learnerNodes.id, conceptId) : undefined;
      const where = and(currentConcepts(ownerId), exclude, isNotNull(learnerNodes.embedding));
      const rows = await withLearnerScope(db, ownerId, (tx) => embeddingSelect(tx, where));
      return rows.flatMap((row) => {
        const embedding = toEmbedding(row);
        return embedding === null ? [] : [embedding];
      });
    },
    linkedConceptIds: async (ownerId, conceptId) => {
      if (!isUuid(conceptId)) return [];
      const touches = or(
        eq(learnerConceptLinks.nodeAId, conceptId),
        eq(learnerConceptLinks.nodeBId, conceptId),
      );
      const rows = await withLearnerScope(db, ownerId, (tx) =>
        tx
          .select({ nodeAId: learnerConceptLinks.nodeAId, nodeBId: learnerConceptLinks.nodeBId })
          .from(learnerConceptLinks)
          .where(and(eq(learnerConceptLinks.learnerId, ownerId), touches)),
      );
      return rows.map((row) => (row.nodeAId === conceptId ? row.nodeBId : row.nodeAId));
    },
  };
}

function embeddingSelect(tx: LearnerTx, where: SQL | undefined) {
  return tx
    .select({
      conceptId: learnerNodes.id,
      threadId: learnerNodes.threadId,
      embedding: learnerNodes.embedding,
    })
    .from(learnerNodes)
    .where(where);
}
