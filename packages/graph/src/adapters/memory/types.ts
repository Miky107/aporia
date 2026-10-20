import type { AddEdge, AddEvidence, AddNode, UpsertFrontier } from "../../delta.js";
import type { ScopeEntry } from "../../frontier/types.js";
import type { KnId, MasteryRow } from "../../mastery/types.js";

// Shared, read-mostly knowledge a test seeds up front (the "published" curriculum).
export interface MemoryCurriculum {
  readonly titles: ReadonlyMap<KnId, string>;
  // knowledge.prereq_closure rows: descendant depends on ancestor, `depth` hops away.
  readonly closure: readonly { readonly descendant: KnId; readonly ancestor: KnId; readonly depth: number }[];
  readonly scopes: ReadonlyMap<string, ReadonlyMap<KnId, ScopeEntry>>;
  readonly misconceptions: readonly { readonly misconceptionId: string; readonly conceptId: KnId; readonly repairedBy: readonly string[] }[];
}

export interface MemoryMoment {
  readonly threadId: string;
  readonly momentId: string;
  readonly figNumber: number;
  readonly title: string;
  readonly createdAt: Date;
}

export type StoredMastery = MasteryRow & { readonly updatedAt: Date };
export type StoredNode = AddNode & { tInvalid: Date | null; readonly seq: number };
export type StoredEdge = AddEdge & { tInvalid: Date | null; readonly seq: number };

// Mutable state of one in-memory graph; keys are `${learnerId}|${id}`.
export interface MemoryGraphState {
  readonly mastery: Map<string, StoredMastery>;
  readonly frontier: Map<string, UpsertFrontier>;
  readonly nodes: Map<string, StoredNode>;
  readonly edges: Map<string, StoredEdge>;
  readonly evidence: Map<string, AddEvidence>;
  readonly moments: MemoryMoment[];
  readonly cursors: Map<string, string>;
}

export const emptyCurriculum = (): MemoryCurriculum => ({
  titles: new Map(),
  closure: [],
  scopes: new Map(),
  misconceptions: [],
});

export const createState = (moments: readonly MemoryMoment[] = []): MemoryGraphState => ({
  mastery: new Map(),
  frontier: new Map(),
  nodes: new Map(),
  edges: new Map(),
  evidence: new Map(),
  moments: [...moments],
  cursors: new Map(),
});

export const keyOf = (learnerId: string, id: string): string => `${learnerId}|${id}`;
