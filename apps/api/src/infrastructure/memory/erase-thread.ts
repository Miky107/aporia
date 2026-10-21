import type { ConceptLink } from "../../ports/concept-links.js";
import type { MemoryTables } from "./tables.js";

// Counts keyed like the db purge. Every key is present, so a thread that is not the owner's reports zeros.
const EMPTY_COUNTS = {
  "interaction.threads": 0,
  "interaction.sessions": 0,
  "interaction.events": 0,
  "interaction.moments": 0,
  "interaction.moment_pins": 0,
  "interaction.thread_summaries": 0,
  "interaction.review_items": 0,
  "interaction.review_answers": 0,
  "interaction.challenges": 0,
  "interaction.slow_layers": 0,
  "learner.coverage_marks": 0,
  "graph.concept_links": 0,
};

const linkOfThread = (link: ConceptLink, eventIds: ReadonlySet<string>): boolean =>
  eventIds.has(link.suggestedEventId) ||
  (link.decidedEventId !== null && eventIds.has(link.decidedEventId));

function ownedSessionIds(tables: MemoryTables, ownerId: string, threadId: string): Set<string> {
  const ids = new Set<string>();
  for (const [id, session] of tables.sessions) {
    if (session.ownerId === ownerId && session.threadId === threadId) ids.add(id);
  }
  return ids;
}

// Returns the ids of the removed events: the thread's own events and those of its sessions.
function eraseEvents(
  tables: MemoryTables,
  ownerId: string,
  threadId: string,
  sessionIds: ReadonlySet<string>,
): Set<string> {
  const events = tables.learnerEvents.get(ownerId) ?? [];
  const removed = new Set(
    events
      .filter((event) => event.threadId === threadId || sessionIds.has(event.sessionId))
      .map((event) => event.id),
  );
  tables.learnerEvents.set(
    ownerId,
    events.filter((event) => !removed.has(event.id)),
  );
  return removed;
}

function eraseMoments(tables: MemoryTables, threadId: string): number {
  const moments = tables.momentsByThread.get(threadId) ?? [];
  for (const moment of moments) tables.moments.delete(moment.id);
  tables.momentsByThread.delete(threadId);
  return moments.length;
}

function erasePins(tables: MemoryTables, threadId: string): number {
  const count = tables.pins.get(threadId)?.size ?? 0;
  tables.pins.delete(threadId);
  tables.figCounters.delete(threadId);
  return count;
}

function eraseSummary(tables: MemoryTables, ownerId: string, threadId: string): number {
  const summaries = tables.summaries.get(ownerId);
  const removed = summaries?.has(threadId) === true ? 1 : 0;
  summaries?.delete(threadId);
  return removed;
}

function eraseReview(
  tables: MemoryTables,
  ownerId: string,
  threadId: string,
): { items: number; answers: number } {
  const items = [...tables.reviewItems.values()].filter(
    (item) => item.ownerId === ownerId && item.threadId === threadId,
  );
  let answers = 0;
  for (const item of items) {
    answers += tables.reviewAnswers.get(item.id)?.length ?? 0;
    tables.reviewAnswers.delete(item.id);
    tables.reviewItems.delete(item.id);
  }
  return { items: items.length, answers };
}

function eraseChallenges(tables: MemoryTables, ownerId: string, threadId: string): number {
  const tracks = [...tables.challenges.values()].filter(
    (track) => track.ownerId === ownerId && track.threadId === threadId,
  );
  for (const track of tracks) tables.challenges.delete(track.id);
  return tracks.length;
}

function eraseSlowLayers(tables: MemoryTables, ownerId: string, threadId: string): number {
  const layers = [...tables.slowLayers].filter(
    ([, row]) => row.layer.ownerId === ownerId && row.layer.threadId === threadId,
  );
  for (const [ref] of layers) tables.slowLayers.delete(ref);
  return layers.length;
}

function eraseCoverage(tables: MemoryTables, ownerId: string, threadId: string): number {
  const marks = tables.coverage.get(ownerId);
  const coverage = [...(marks ?? [])].filter(([, mark]) => mark.threadId === threadId);
  for (const [key] of coverage) marks?.delete(key);
  return coverage.length;
}

function eraseLinks(tables: MemoryTables, ownerId: string, eventIds: ReadonlySet<string>): number {
  const links = tables.conceptGraph.links.get(ownerId);
  const linked = [...(links ?? [])].filter(([, link]) => linkOfThread(link, eventIds));
  for (const [id] of linked) links?.delete(id);
  return linked.length;
}

function eraseThreadRow(
  tables: MemoryTables,
  ownerId: string,
  threadId: string,
  sessionIds: ReadonlySet<string>,
): void {
  tables.threads.delete(threadId);
  const owned = tables.threadsByOwner.get(ownerId);
  if (owned !== undefined)
    tables.threadsByOwner.set(
      ownerId,
      owned.filter((thread) => thread.id !== threadId),
    );
  for (const id of sessionIds) tables.sessions.delete(id);
}

/**
 * Removes one thread of the owner from the process-local tables (ADR-025, thread scope) and returns counts per table.
 * Nothing of another thread or owner is touched. Curriculum versions live in the curriculum store and are removed there.
 * Memory limits: the event store's session streams are not indexed by thread, so they keep their entries (the db purge
 * removes the matching rows).
 * TODO(privacy thread erasure): the memory notebook projection (per-owner state and utterance texts) is not keyed by
 * thread; remove the thread's utterances and projected entries once the memory notebook keeps thread keys.
 */
export function eraseMemoryThread(
  tables: MemoryTables,
  ownerId: string,
  threadId: string,
): Record<string, number> {
  if (tables.threads.get(threadId)?.ownerId !== ownerId) return { ...EMPTY_COUNTS };
  const sessionIds = ownedSessionIds(tables, ownerId, threadId);
  const eventIds = eraseEvents(tables, ownerId, threadId, sessionIds);
  const review = eraseReview(tables, ownerId, threadId);
  const counts: Record<string, number> = {
    "interaction.threads": 1,
    "interaction.sessions": sessionIds.size,
    "interaction.events": eventIds.size,
    "interaction.moments": eraseMoments(tables, threadId),
    "interaction.moment_pins": erasePins(tables, threadId),
    "interaction.thread_summaries": eraseSummary(tables, ownerId, threadId),
    "interaction.review_items": review.items,
    "interaction.review_answers": review.answers,
    "interaction.challenges": eraseChallenges(tables, ownerId, threadId),
    "interaction.slow_layers": eraseSlowLayers(tables, ownerId, threadId),
    "learner.coverage_marks": eraseCoverage(tables, ownerId, threadId),
    "graph.concept_links": eraseLinks(tables, ownerId, eventIds),
  };
  eraseThreadRow(tables, ownerId, threadId, sessionIds);
  return counts;
}
