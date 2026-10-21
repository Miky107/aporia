import type {
  AddEdge,
  AddEvidence,
  AddLink,
  AddNode,
  DecideLink,
  Delta,
  KnId,
  MasteryRow,
  OpenPin,
  ProjectionStore,
  ScopeEntry,
  UpsertFrontier,
} from "./types";

export interface CurriculumFixture {
  readonly contractId: string | null;
  // concept -> its direct prerequisites
  readonly prereqs: Readonly<Record<KnId, readonly KnId[]>>;
  readonly scope: Readonly<Record<KnId, ScopeEntry>>;
}

export interface MemoryState {
  readonly nodes: Map<string, AddNode>;
  readonly edges: Map<string, AddEdge>;
  readonly invalidated: Map<string, Date>;
  readonly mastery: Map<KnId, MasteryRow>;
  readonly frontier: Map<KnId, UpsertFrontier>;
  readonly evidence: Map<string, AddEvidence>;
  readonly pins: OpenPin[];
  readonly closedPins: Map<string, Date>;
  readonly links: Map<string, AddLink>;
  readonly linkDecisions: Map<string, DecideLink>;
  cursor: string | null;
}

const DUE_LIMIT = 100;

export interface MemoryProjectionStore extends ProjectionStore {
  readonly state: MemoryState;
}

function dependentsOf(fixture: CurriculumFixture, ids: readonly KnId[]): Map<KnId, KnId[]> {
  const wanted = new Set(ids);
  const result = new Map<KnId, KnId[]>();
  for (const [dependent, list] of Object.entries(fixture.prereqs)) {
    for (const ancestor of list.filter((id) => wanted.has(id))) {
      result.set(ancestor, [...(result.get(ancestor) ?? []), dependent]);
    }
  }
  return result;
}

type Appliers = {
  [K in Delta["op"]]: (state: MemoryState, delta: Extract<Delta, { op: K }>) => void;
};

const putIfAbsent = <V>(map: Map<string, V>, key: string, value: V): void => {
  if (!map.has(key)) {
    map.set(key, value);
  }
};

// The table's unique pair key (learner, nodes, relation): a repeated suggestion keeps the first row.
function addLink(state: MemoryState, link: AddLink): void {
  const repeated = [...state.links.values()].some(
    (row) =>
      row.learnerId === link.learnerId &&
      row.relation === link.relation &&
      row.nodeAId === link.nodeAId &&
      row.nodeBId === link.nodeBId,
  );
  if (!repeated) putIfAbsent(state.links, link.id, link);
}

// Only a suggested link can be decided, and only once: the database update is guarded by the same status check.
function settleLink(state: MemoryState, decision: DecideLink): void {
  const link = state.links.get(decision.linkId);
  if (
    link === undefined ||
    link.learnerId !== decision.learnerId ||
    state.linkDecisions.has(decision.linkId)
  )
    return;
  state.linkDecisions.set(decision.linkId, decision);
}

// Declarative per-op reducers; the mapped type forces one entry per Delta variant.
const APPLIERS: Appliers = {
  AddNode: (state, d) => {
    putIfAbsent(state.nodes, d.id, d);
  },
  AddEdge: (state, d) => {
    putIfAbsent(state.edges, d.id, d);
  },
  Invalidate: (state, d) => {
    putIfAbsent(state.invalidated, d.id, d.at);
  },
  UpsertMastery: (state, d) => void state.mastery.set(d.row.knId, d.row),
  UpsertFrontier: (state, d) => void state.frontier.set(d.knId, d),
  DropFrontier: (state, d) => void state.frontier.delete(d.knId),
  AddEvidence: (state, d) => {
    putIfAbsent(state.evidence, d.eventId, d);
  },
  OpenPin: (state, d) => void state.pins.push(d),
  ClosePin: (state, d) => void state.closedPins.set(d.momentId, d.at),
  AddLink: addLink,
  DecideLink: settleLink,
};

function applyOne(state: MemoryState, delta: Delta): void {
  (APPLIERS[delta.op] as (s: MemoryState, d: Delta) => void)(state, delta);
}

function emptyState(): MemoryState {
  return {
    nodes: new Map(),
    edges: new Map(),
    invalidated: new Map(),
    mastery: new Map(),
    frontier: new Map(),
    evidence: new Map(),
    pins: [],
    closedPins: new Map(),
    links: new Map(),
    linkDecisions: new Map(),
    cursor: null,
  };
}

// In-memory ProjectionStore for unit tests: same port as the Drizzle store, curriculum from a fixture.
export function createMemoryProjectionStore(fixture: CurriculumFixture): MemoryProjectionStore {
  const state = emptyState();
  const scopeEntries = new Map(Object.entries(fixture.scope));
  return {
    state,
    load: (event, plan) => {
      const due = plan.due
        ? [...state.mastery.values()]
            .filter((row) => row.nextReviewAt !== null && row.nextReviewAt <= event.ts)
            .slice(0, DUE_LIMIT)
            .map((row) => row.knId)
        : [];
      const touched = [...new Set([...plan.knIds, ...due])];
      const dependents = plan.withDependents
        ? dependentsOf(fixture, touched)
        : new Map<KnId, KnId[]>();
      const affected = [...new Set([...touched, ...[...dependents.values()].flat()])];
      const prereqs = new Map(affected.map((id) => [id, fixture.prereqs[id] ?? []] as const));
      const everything = new Set([...affected, ...[...prereqs.values()].flat()]);
      const mastery = new Map([...state.mastery].filter(([id]) => everything.has(id)));
      const scope = new Map([...scopeEntries].filter(([id]) => affected.includes(id)));
      const threadKns = new Set(
        [...state.evidence.values()]
          .filter((item) => item.threadId === event.threadId && event.threadId !== null)
          .flatMap((item) => item.knIds)
          .filter((id) => affected.includes(id)),
      );
      const maxUnlocks = Math.max(0, ...[...scopeEntries.values()].map((entry) => entry.unlocks));
      return Promise.resolve({
        event,
        mastery,
        dependents,
        prereqs,
        contractId: fixture.contractId,
        scope,
        maxUnlocks,
        threadKns,
        due,
      });
    },
    apply: (_learnerId, deltas) => {
      for (const delta of deltas) {
        applyOne(state, delta);
      }
      return Promise.resolve();
    },
    advanceCursor: (_learnerId, eventId) => {
      state.cursor = eventId;
      return Promise.resolve();
    },
  };
}
