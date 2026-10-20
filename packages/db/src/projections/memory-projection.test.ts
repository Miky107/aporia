import { describe, expect, it } from "vitest";
import { type CurriculumFixture, createMemoryProjectionStore } from "./memory-store";
import { projectEvent } from "./runner";
import type { ProjectableEvent } from "./types";

const LEARNER = "learner-1";
const A = "kn-a";
const B = "kn-b";
const fixture: CurriculumFixture = {
  contractId: "contract-1",
  prereqs: { [A]: [], [B]: [A] },
  scope: {
    [A]: { authorOrder: 0, mandatory: true, unlocks: 1 },
    [B]: { authorOrder: 1, mandatory: false, unlocks: 0 },
  },
};

let seq = 0;
function event(type: string, payload: Record<string, unknown>): ProjectableEvent {
  seq += 1;
  return {
    id: `E${String(seq).padStart(4, "0")}`,
    learnerId: LEARNER,
    threadId: "thread-1",
    sessionId: "s1",
    ts: new Date(Date.UTC(2026, 0, seq)),
    type,
    payload,
  };
}

const evidence = (knId: string, kind: string, outcome = "consistent"): ProjectableEvent =>
  event("evidence.recorded", { knIds: [knId], kind, outcome });

describe("projector over the in-memory store", () => {
  it("opens the frontier at the roots and unlocks dependents as the prerequisite is learned", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, evidence(A, "solve"));
    expect(store.state.mastery.get(A)?.state).toBe("practiced");
    expect(store.state.frontier.get(B)?.stretch).toBe(false);
    expect(store.state.frontier.get(A)).toBeDefined();
  });

  it("drops a concept from the frontier once it is demonstrated", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, evidence(A, "justify"));
    for (let i = 0; i < 6; i += 1) {
      await projectEvent(store, evidence(A, "solve"));
    }
    expect(store.state.mastery.get(A)?.state).toBe("demonstrated");
    expect(store.state.frontier.has(A)).toBe(false);
  });

  it("creates deterministic nodes and about-edges for interpretations", async () => {
    const first = createMemoryProjectionStore(fixture);
    const second = createMemoryProjectionStore(fixture);
    const made = event("interpretation.made", { title: "x", knIds: [A, B] });
    await projectEvent(first, made);
    await projectEvent(second, made);
    expect([...first.state.nodes.keys()]).toEqual([...second.state.nodes.keys()]);
    expect(first.state.edges.size).toBe(2);
  });

  it("opens and closes pins", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, event("moment.pin", { momentId: "m1", pinnedName: "Mi curva" }));
    await projectEvent(store, event("moment.unpin", { momentId: "m1" }));
    expect(store.state.pins).toHaveLength(1);
    expect(store.state.closedPins.has("m1")).toBe(true);
  });

  it("advances the cursor for event types without a handler", async () => {
    const store = createMemoryProjectionStore(fixture);
    const turn = event("turn.user", { text: "hello" });
    await projectEvent(store, turn);
    expect(store.state.cursor).toBe(turn.id);
    expect(store.state.nodes.size).toBe(0);
  });

  it("is idempotent when the same event is projected twice", async () => {
    const store = createMemoryProjectionStore(fixture);
    const once = evidence(A, "solve");
    await projectEvent(store, once);
    const snapshot = JSON.stringify([...store.state.evidence.values()]);
    await projectEvent(store, once);
    expect(store.state.evidence.size).toBe(1);
    expect(JSON.stringify([...store.state.evidence.values()])).toBe(snapshot);
  });
});
