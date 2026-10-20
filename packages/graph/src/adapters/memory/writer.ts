import type { AddEdge, AddEvidence, AddNode, GraphDelta, Invalidate, UpsertFrontier, UpsertMastery } from "../../delta.js";
import type { GraphWriter } from "../../ports/writer.js";
import { keyOf, type MemoryGraphState } from "./types.js";

// Mirrors the db sink: AddNode/AddEdge/AddEvidence are insert-if-absent (replay-safe), the rest overwrite.
function addNode(state: MemoryGraphState, d: AddNode): void {
  const key = keyOf(d.learnerId, d.id);
  if (!state.nodes.has(key)) {
    state.nodes.set(key, { ...d, tInvalid: null, seq: state.nodes.size });
  }
}

function addEdge(state: MemoryGraphState, d: AddEdge): void {
  const key = keyOf(d.learnerId, d.id);
  if (!state.edges.has(key)) {
    state.edges.set(key, { ...d, tInvalid: null, seq: state.edges.size });
  }
}

function invalidate(state: MemoryGraphState, d: Invalidate): void {
  const target = (d.target === "node" ? state.nodes : state.edges).get(keyOf(d.learnerId, d.id));
  if (target !== undefined && target.tInvalid === null) {
    target.tInvalid = d.at;
  }
}

function upsertMastery(state: MemoryGraphState, d: UpsertMastery): void {
  state.mastery.set(keyOf(d.learnerId, d.row.knId), { ...d.row, updatedAt: d.at });
}

function upsertFrontier(state: MemoryGraphState, d: UpsertFrontier): void {
  state.frontier.set(`${d.learnerId}|${d.contractId}|${d.knId}`, d);
}

function addEvidence(state: MemoryGraphState, d: AddEvidence): void {
  const key = keyOf(d.learnerId, d.eventId);
  if (!state.evidence.has(key)) {
    state.evidence.set(key, d);
  }
}

function applyOne(state: MemoryGraphState, delta: GraphDelta): void {
  switch (delta.op) {
    case "AddNode":
      addNode(state, delta);
      break;
    case "AddEdge":
      addEdge(state, delta);
      break;
    case "Invalidate":
      invalidate(state, delta);
      break;
    case "UpsertMastery":
      upsertMastery(state, delta);
      break;
    case "UpsertFrontier":
      upsertFrontier(state, delta);
      break;
    case "DropFrontier":
      state.frontier.delete(`${delta.learnerId}|${delta.contractId}|${delta.knId}`);
      break;
    case "AddEvidence":
      addEvidence(state, delta);
      break;
  }
}

export function createMemoryWriter(state: MemoryGraphState): GraphWriter {
  return {
    apply: (_learnerId, deltas) => {
      deltas.forEach((delta) => { applyOne(state, delta); });
      return Promise.resolve();
    },
  };
}
