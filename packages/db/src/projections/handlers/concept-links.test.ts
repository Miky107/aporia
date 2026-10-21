import { describe, expect, it } from "vitest";
import {
  type CurriculumFixture,
  createMemoryProjectionStore,
  type MemoryProjectionStore,
} from "../memory-store";
import { projectEvent } from "../runner";
import type { ProjectableEvent } from "../types";

const LEARNER = "learner-1";
const fixture: CurriculumFixture = { contractId: null, prereqs: {}, scope: {} };

const LINK = "0a6f3c2e-1b4d-4e8f-9a7c-000000000001";
const OTHER_LINK = "0a6f3c2e-1b4d-4e8f-9a7c-000000000002";
const ALPHA = "0a6f3c2e-1b4d-4e8f-9a7c-00000000000a";
const BETA = "0a6f3c2e-1b4d-4e8f-9a7c-00000000000b";

let seq = 0;
function event(type: string, payload: Record<string, unknown>): ProjectableEvent {
  seq += 1;
  return {
    id: `E${String(seq).padStart(4, "0")}`,
    learnerId: LEARNER,
    threadId: null,
    sessionId: "s1",
    ts: new Date(Date.UTC(2026, 0, seq)),
    type,
    payload,
  };
}

// The conceptLink fields sit at the top level of the payload (asyncapi linkSuggested / linkConfirmed / linkRejected).
function link(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    linkId: LINK,
    nodeAId: ALPHA,
    nodeBId: BETA,
    relation: "same_concept",
    mapping: null,
    score: 0.91,
    ...overrides,
  };
}

function statusOf(store: MemoryProjectionStore, linkId: string): string {
  return store.state.linkDecisions.get(linkId)?.status ?? "suggested";
}

describe("link suggestions over the in-memory store", () => {
  it("stores a suggestion as a system link, smaller node id first for symmetric relations", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, event("link.suggested", link({ nodeAId: BETA, nodeBId: ALPHA })));
    expect(store.state.links.get(LINK)).toMatchObject({
      nodeAId: ALPHA,
      nodeBId: BETA,
      origin: "system",
      score: 0.91,
    });
  });

  it("keeps the suggested order for an asymmetric relation", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(
      store,
      event("link.suggested", link({ relation: "prerequisite", nodeAId: BETA, nodeBId: ALPHA })),
    );
    expect(store.state.links.get(LINK)).toMatchObject({
      nodeAId: BETA,
      nodeBId: ALPHA,
      relation: "prerequisite",
    });
  });

  it("marks a suggestion without a score as a joint link", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, event("link.suggested", link({ score: undefined })));
    expect(store.state.links.get(LINK)).toMatchObject({ origin: "joint", score: null });
  });

  it("drops self links, analogies without a mapping and scores out of range", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, event("link.suggested", link({ nodeBId: ALPHA })));
    await projectEvent(
      store,
      event("link.suggested", link({ linkId: OTHER_LINK, relation: "analogy" })),
    );
    await projectEvent(store, event("link.suggested", link({ linkId: OTHER_LINK, score: 1.5 })));
    expect(store.state.links.size).toBe(0);
  });

  it("keeps an analogy that names its mapping", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(
      store,
      event(
        "link.suggested",
        link({ relation: "analogy", mapping: "resistance plays the role of friction" }),
      ),
    );
    expect(store.state.links.get(LINK)?.mapping).toBe("resistance plays the role of friction");
  });
});

describe("link suggestion identity over the in-memory store", () => {
  it("drops a link whose ids are not uuids", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, event("link.suggested", link({ linkId: "not-a-uuid" })));
    expect(store.state.links.size).toBe(0);
  });

  it("keeps one row per pair and relation, and projecting the same suggestion twice changes nothing", async () => {
    const store = createMemoryProjectionStore(fixture);
    const suggested = event("link.suggested", link());
    await projectEvent(store, suggested);
    await projectEvent(store, suggested);
    await projectEvent(store, event("link.suggested", link({ linkId: OTHER_LINK, score: 0.85 })));
    expect([...store.state.links.keys()]).toEqual([LINK]);
    await projectEvent(
      store,
      event("link.suggested", link({ linkId: OTHER_LINK, relation: "prerequisite" })),
    );
    expect([...store.state.links.keys()]).toEqual([LINK, OTHER_LINK]);
  });
});

describe("link decisions over the in-memory store", () => {
  it("records the person's confirmation and does not flip it on a later rejection", async () => {
    const store = createMemoryProjectionStore(fixture);
    const confirmed = event("link.confirmed", link());
    await projectEvent(store, event("link.suggested", link()));
    await projectEvent(store, confirmed);
    await projectEvent(store, event("link.rejected", link()));
    expect(statusOf(store, LINK)).toBe("confirmed");
    expect(store.state.linkDecisions.get(LINK)?.eventId).toBe(confirmed.id);
  });

  it("records a rejection of a suggestion and keeps the row", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, event("link.suggested", link()));
    await projectEvent(store, event("link.rejected", link()));
    expect(statusOf(store, LINK)).toBe("rejected");
    expect(store.state.links.has(LINK)).toBe(true);
  });

  it("ignores a decision for a link that was never suggested", async () => {
    const store = createMemoryProjectionStore(fixture);
    await projectEvent(store, event("link.confirmed", link()));
    expect(store.state.linkDecisions.size).toBe(0);
    expect(store.state.links.size).toBe(0);
  });
});
