import type { Moment } from "@aporia/core/generated";
import type { CoverageMarkEvent } from "@aporia/graph";
import type { MomentRef } from "../../domain/moment/moment.js";
import type { MomentPin } from "../../domain/moment/pin.js";
import type { Session } from "../../domain/session/session.js";
import type { Thread } from "../../domain/thread/thread.js";
import type { ProjectionState } from "../../domain/notebook/entry.js";
import type { ChallengeTrack } from "../../domain/challenge/challenge-track.js";
import type { ReviewAnswer, ReviewItem } from "../../domain/review/review-item.js";
import type { ConceptLink } from "../../ports/concept-links.js";
import type { LearnerEvent } from "../../ports/learner-events.js";
import type { ThreadSummary } from "../../ports/notebook.js";
import type { SlowLayer } from "../../ports/slow-layers.js";

/** A concept node: its title, the threads that mention it, and its embedding (null until it is embedded). */
export interface ConceptNodeRow {
  readonly title: string;
  readonly threadIds: readonly string[];
  readonly embedding: readonly number[] | null;
}

/** The in-process rows every memory repository shares. Lookups are O(1) maps; lists are per-parent arrays. */
export interface MemoryTables {
  readonly threads: Map<string, Thread>;
  readonly threadsByOwner: Map<string, Thread[]>;
  readonly sessions: Map<string, Session>;
  readonly moments: Map<string, Moment>;
  readonly momentsByThread: Map<string, Moment[]>;
  readonly figCounters: Map<string, number>;
  readonly pins: Map<string, Map<string, MomentPin>>;
  /** Notebook projection per owner. */
  readonly notebooks: Map<string, ProjectionState>;
  /** Utterance texts per owner, by utterance (turn) id. */
  readonly utterances: Map<string, Map<string, string>>;
  /** Thread summaries per owner, by thread id. */
  readonly summaries: Map<string, Map<string, ThreadSummary>>;
  readonly reviewItems: Map<string, ReviewItem>;
  /** Answers per review item id, oldest first. */
  readonly reviewAnswers: Map<string, ReviewAnswer[]>;
  /** Challenge tracks by id; one per (owner, concept key). */
  readonly challenges: Map<string, ChallengeTrack>;
  /** Slow layers by sandbox ref, with whether their one gap was reported. */
  readonly slowLayers: Map<string, { readonly layer: SlowLayer; readonly gapReported: boolean }>;
  /** Learner-wide event log per owner, in insertion order. */
  readonly learnerEvents: Map<string, LearnerEvent[]>;
  /** Concept label per owner, by moment id. Written by the coverage ledger in the db; by tests here. */
  readonly concepts: Map<string, Map<string, string>>;
  /** Coverage marks per owner, by `eventId|conceptKey|mark` (the db primary key without the thread). ADR-036 decision 6. */
  readonly coverage: Map<string, Map<string, CoverageMarkEvent>>;
  /** Concept links per owner, by link id, and concept nodes per owner, by concept id (ADR-036). Seeded by tests until the memory backend projects link events. */
  readonly conceptGraph: {
    readonly links: Map<string, Map<string, ConceptLink>>;
    readonly concepts: Map<string, Map<string, ConceptNodeRow>>;
  };
}

export function createMemoryTables(): MemoryTables {
  return {
    threads: new Map(),
    threadsByOwner: new Map(),
    sessions: new Map(),
    moments: new Map(),
    momentsByThread: new Map(),
    figCounters: new Map(),
    pins: new Map(),
    notebooks: new Map(),
    utterances: new Map(),
    summaries: new Map(),
    reviewItems: new Map(),
    reviewAnswers: new Map(),
    challenges: new Map(),
    slowLayers: new Map(),
    learnerEvents: new Map(),
    concepts: new Map(),
    coverage: new Map(),
    conceptGraph: { links: new Map(), concepts: new Map() },
  };
}

export function appendTo<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list === undefined) map.set(key, [value]);
  else list.push(value);
}

/** The per-owner map inside `maps`, created on first use. */
export function ownerMap<T>(maps: Map<string, Map<string, T>>, ownerId: string): Map<string, T> {
  const known = maps.get(ownerId);
  if (known !== undefined) return known;
  const fresh = new Map<string, T>();
  maps.set(ownerId, fresh);
  return fresh;
}

/** Runs a repository step now; a DomainError it throws becomes a rejected promise, as in the db adapter. */
export function attempt<T>(step: () => T): Promise<T> {
  return new Promise<T>((resolve) => {
    resolve(step());
  });
}

/** Name the person pinned the moment under, or null. Pins are keyed by thread, then moment. */
export function pinnedNameOf(tables: MemoryTables, moment: Moment): string | null {
  return tables.pins.get(moment.threadId)?.get(moment.id)?.name ?? null;
}

export function toMomentRef(moment: Moment, pinnedName: string | null): MomentRef {
  return {
    id: moment.id,
    threadId: moment.threadId,
    sessionId: moment.sessionId,
    turnId: moment.turnId,
    title: moment.title,
    figNumber: moment.figNumber ?? 0,
    pinnedName,
  };
}
