import { pageNewestFirst, type Page, type PageRequest } from "../../domain/cursor.js";
import type {
  ConceptEmbedding,
  ConceptHit,
  ConceptLink,
  ConceptLinkStore,
  LinkStatus,
  TitledConceptLink,
} from "../../ports/concept-links.js";
import { attempt, ownerMap, type ConceptNodeRow, type MemoryTables } from "./tables.js";

/**
 * Test seeding. The memory backend does not project link events yet (TODO: wire the link projector to the memory
 * event store), so tests write the rows the projector would write. The service never receives this interface.
 */
export interface MemoryConceptLinkStore extends ConceptLinkStore {
  seedConcept(ownerId: string, conceptId: string, node: ConceptNodeRow): void;
  seedLink(ownerId: string, link: ConceptLink): void;
}

function entriesOf<T>(maps: Map<string, Map<string, T>>, ownerId: string): [string, T][] {
  return [...(maps.get(ownerId)?.entries() ?? [])];
}

function valuesOf<T>(maps: Map<string, Map<string, T>>, ownerId: string): T[] {
  return [...(maps.get(ownerId)?.values() ?? [])];
}

function embeddingOf(conceptId: string, node: ConceptNodeRow): ConceptEmbedding | null {
  if (node.embedding === null) return null;
  return { conceptId, threadIds: node.threadIds, vector: node.embedding };
}

function partnersOf(link: ConceptLink, conceptId: string): string[] {
  if (link.nodeAId === conceptId) return [link.nodeBId];
  return link.nodeBId === conceptId ? [link.nodeAId] : [];
}

/** One keyset page of links, newest first by `recordedAt`. The cursor is keyed by `createdAt`, so each link is wrapped. */
function pageOfLinks(
  links: readonly TitledConceptLink[],
  request: PageRequest,
): Page<TitledConceptLink> {
  const wrapped = links.map((link) => ({ createdAt: link.recordedAt, id: link.id, link }));
  const page = pageNewestFirst(wrapped, request);
  return { items: page.items.map((entry) => entry.link), nextCursor: page.nextCursor };
}

function titleOf(
  concepts: ReadonlyMap<string, ConceptNodeRow> | undefined,
  conceptId: string,
): string | null {
  return concepts?.get(conceptId)?.title ?? null;
}

/** A link with the titles of its two concepts, read from the owner's concept nodes. */
function titled(
  link: ConceptLink,
  concepts: ReadonlyMap<string, ConceptNodeRow> | undefined,
): TitledConceptLink {
  return {
    ...link,
    fromTitle: titleOf(concepts, link.nodeAId),
    toTitle: titleOf(concepts, link.nodeBId),
  };
}

/** A link belongs to the thread of its suggesting session, as the db reads the suggesting event's thread. */
function inThread(
  link: ConceptLink,
  threadId: string | undefined,
  sessions: MemoryTables["sessions"],
): boolean {
  return threadId === undefined || sessions.get(link.sessionId)?.threadId === threadId;
}

function byTitleThenId(a: ConceptHit, b: ConceptHit): number {
  if (a.title !== b.title) return a.title < b.title ? -1 : 1;
  if (a.conceptId === b.conceptId) return 0;
  return a.conceptId < b.conceptId ? -1 : 1;
}

export function createMemoryConceptLinkStore(tables: MemoryTables): MemoryConceptLinkStore {
  const { links, concepts } = tables.conceptGraph;
  const { sessions } = tables;
  return {
    seedConcept: (ownerId, conceptId, node) => {
      ownerMap(concepts, ownerId).set(conceptId, node);
    },
    seedLink: (ownerId, link) => {
      ownerMap(links, ownerId).set(link.id, link);
    },
    listLinks: (ownerId, status: LinkStatus | null, request: PageRequest, threadId?: string) =>
      attempt(() =>
        pageOfLinks(
          valuesOf(links, ownerId)
            .filter(
              (link) =>
                (status === null || link.status === status) && inThread(link, threadId, sessions),
            )
            .map((link) => titled(link, concepts.get(ownerId))),
          request,
        ),
      ),
    getLink: (ownerId, linkId) => {
      const link = links.get(ownerId)?.get(linkId);
      return Promise.resolve(link === undefined ? null : titled(link, concepts.get(ownerId)));
    },
    searchConcepts: (ownerId, query, limit) => {
      const needle = query.toLowerCase();
      const hits = entriesOf(concepts, ownerId)
        .filter(([, node]) => node.title.toLowerCase().includes(needle))
        .map(([conceptId, node]): ConceptHit => ({ conceptId, title: node.title }))
        .sort(byTitleThenId)
        .slice(0, limit);
      return Promise.resolve(hits);
    },
    conceptEmbedding: (ownerId, conceptId) => {
      const node = concepts.get(ownerId)?.get(conceptId);
      return Promise.resolve(node === undefined ? null : embeddingOf(conceptId, node));
    },
    candidateEmbeddings: (ownerId, conceptId) => {
      const pool = entriesOf(concepts, ownerId)
        .filter(([id]) => id !== conceptId)
        .map(([id, node]) => embeddingOf(id, node))
        .filter((embedding): embedding is ConceptEmbedding => embedding !== null);
      return Promise.resolve(pool);
    },
    linkedConceptIds: (ownerId, conceptId) =>
      Promise.resolve(valuesOf(links, ownerId).flatMap((link) => partnersOf(link, conceptId))),
  };
}
