import { directPrereqs } from "../../closure/chain.js";
import type { ScopeEntry } from "../../frontier/types.js";
import type { KnId } from "../../mastery/types.js";
import type { OpenHold } from "../../misconception/types.js";
import type { ProjectableEvent, ProjectionState, ProjectionStore } from "../../ports/projection.js";
import { keyOf, type MemoryCurriculum, type MemoryGraphState } from "./types.js";

function groupDirect(closure: MemoryCurriculum["closure"], pick: "ancestor" | "descendant", ids: ReadonlySet<KnId>): Map<KnId, KnId[]> {
  const grouped = new Map<KnId, KnId[]>();
  const other = pick === "ancestor" ? "descendant" : "ancestor";
  for (const row of closure) {
    if (row.depth === 1 && ids.has(row[pick])) {
      grouped.set(row[pick], [...(grouped.get(row[pick]) ?? []), row[other]]);
    }
  }
  return grouped;
}

function holdsOn(state: MemoryGraphState, curriculum: MemoryCurriculum, event: ProjectableEvent, ids: ReadonlySet<KnId>): OpenHold[] {
  return [...state.edges.values()]
    .filter((edge) => edge.learnerId === event.learnerId && edge.edgeKind === "holds" && edge.tInvalid === null)
    .flatMap((edge): OpenHold[] => {
      const known = curriculum.misconceptions.find((m) => m.misconceptionId === edge.toKnId);
      if (known === undefined || !ids.has(known.conceptId)) {
        return [];
      }
      const representations = [...state.evidence.values()]
        .filter((row) => row.learnerId === event.learnerId && row.outcome === "consistent" && row.knIds.includes(known.conceptId) && row.createdAt >= edge.tValid)
        .map((row) => row.kind);
      return [{ holdId: edge.id, misconceptionId: known.misconceptionId, conceptId: known.conceptId, confidence: edge.confidence ?? 0, openedAt: edge.tValid, representations: [...new Set(representations)] }];
    });
}

export function createMemoryStore(state: MemoryGraphState, curriculum: MemoryCurriculum, contractOf: (event: ProjectableEvent) => string | null): ProjectionStore {
  return {
    load: (event, plan) => {
      const ids = new Set(plan.knIds);
      const contractId = contractOf(event);
      const scope: ReadonlyMap<KnId, ScopeEntry> = contractId === null ? new Map<KnId, ScopeEntry>() : (curriculum.scopes.get(contractId) ?? new Map<KnId, ScopeEntry>());
      const dependents = plan.withDependents ? groupDirect(curriculum.closure, "ancestor", ids) : new Map<KnId, KnId[]>();
      const touched = new Set([...ids, ...[...dependents.values()].flat()]);
      const prereqs = new Map([...touched].map((knId) => [knId, directPrereqs(curriculum.closure.filter((row) => row.descendant === knId).map((row) => ({ knId: row.ancestor, depth: row.depth })))] as const));
      const needed = new Set([...touched, ...[...prereqs.values()].flat()]);
      const mastery = new Map(
        [...needed].flatMap((knId) => {
          const row = state.mastery.get(keyOf(event.learnerId, knId));
          return row === undefined ? [] : [[knId, row] as const];
        }),
      );
      const threadKns = new Set([...state.evidence.values()].filter((row) => row.threadId === event.threadId && row.learnerId === event.learnerId).flatMap((row) => row.knIds));
      const loaded: ProjectionState = {
        mastery,
        dependents,
        prereqs,
        contractId,
        scope,
        maxUnlocks: Math.max(0, ...[...scope.values()].map((entry) => entry.unlocks)),
        threadKns,
        openHolds: holdsOn(state, curriculum, event, ids),
      };
      return Promise.resolve(loaded);
    },
    advanceCursor: (learnerId, eventId) => {
      state.cursors.set(learnerId, eventId);
      return Promise.resolve();
    },
  };
}
