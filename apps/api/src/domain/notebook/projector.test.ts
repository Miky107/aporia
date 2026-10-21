import { describe, expect, it } from "vitest";
import { EMPTY_PROJECTION, type NotebookEntry, type ProjectionState } from "./entry.js";
import { NOTEBOOK_TEXT_MAX, project, type ProjectableEvent } from "./projector.js";

const NO_UTTERANCES = { utteranceText: (): undefined => undefined };
const T0 = new Date("2026-10-20T09:00:00.000Z");

function event(
  id: string,
  type: string,
  payload: Record<string, unknown> = {},
  sessionId = "s1",
): ProjectableEvent {
  return { id, sessionId, threadId: "t1", createdAt: T0, type, payload };
}

function pinned(id: string, momentId: string, pinnedName?: string): ProjectableEvent {
  return event(
    id,
    "moment.pin",
    pinnedName === undefined ? { momentId } : { momentId, pinnedName },
  );
}

function entriesOf(state: ProjectionState, kind: NotebookEntry["kind"]): NotebookEntry[] {
  return state.entries.filter((entry) => entry.kind === kind);
}

describe("project: pins", () => {
  it("adds a pin entry with the pinned name and the thread", () => {
    const state = project(
      EMPTY_PROJECTION,
      [pinned("e1", "m1", "Area under a curve")],
      NO_UTTERANCES,
    );
    expect(state.entries).toEqual([
      {
        kind: "pin",
        sourceEventId: "e1",
        sessionId: "s1",
        threadId: "t1",
        createdAt: T0,
        momentId: "m1",
        text: "Area under a curve",
        closedBy: null,
      },
    ]);
  });

  it("leaves the name empty when the pin has none, so the service can fill it from the moment", () => {
    const state = project(EMPTY_PROJECTION, [pinned("e1", "m1")], NO_UTTERANCES);
    expect(state.entries[0]?.text).toBe("");
  });

  it("closes the pin on unpin and keeps the entry for replay", () => {
    const events = [pinned("e1", "m1", "A"), event("e2", "moment.unpin", { momentId: "m1" })];
    const state = project(EMPTY_PROJECTION, events, NO_UTTERANCES);
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0]?.closedBy).toBe("e2");
  });

  it("does not resurrect an unpinned moment when the pin event is seen again", () => {
    const first = project(
      EMPTY_PROJECTION,
      [pinned("e1", "m1", "A"), event("e2", "moment.unpin", { momentId: "m1" })],
      NO_UTTERANCES,
    );
    const replayed = project(first, [pinned("e1", "m1", "A")], NO_UTTERANCES);
    expect(replayed.entries[0]?.closedBy).toBe("e2");
    expect(replayed.entries).toHaveLength(1);
  });
});

describe("project: idempotence and cursor", () => {
  it("adds nothing when the same events are projected twice", () => {
    const events = [
      pinned("e1", "m1", "A"),
      event("e2", "moment.pin", { momentId: "m2", pinnedName: "B" }),
    ];
    const once = project(EMPTY_PROJECTION, events, NO_UTTERANCES);
    const twice = project(once, events, NO_UTTERANCES);
    expect(twice).toEqual(once);
  });

  it("advances the cursor to the last event read, including skipped ones", () => {
    const state = project(
      EMPTY_PROJECTION,
      [pinned("e1", "m1", "A"), event("e9", "system.tick", { now: "x" })],
      NO_UTTERANCES,
    );
    expect(state.cursor).toBe("e9");
    expect(state.entries).toHaveLength(1);
  });

  it("skips unknown event types without adding entries", () => {
    const state = project(EMPTY_PROJECTION, [event("e1", "graph.linked", { a: 1 })], NO_UTTERANCES);
    expect(state.entries).toEqual([]);
    expect(state.cursor).toBe("e1");
  });

  it("does not mutate the input state or events", () => {
    const events = [pinned("e1", "m1", "A"), event("e2", "moment.unpin", { momentId: "m1" })];
    const state: ProjectionState = project(
      EMPTY_PROJECTION,
      [pinned("e0", "m0", "Z")],
      NO_UTTERANCES,
    );
    const stateSnapshot = JSON.stringify(state);
    const eventsSnapshot = JSON.stringify(events);
    project(state, events, NO_UTTERANCES);
    expect(JSON.stringify(state)).toBe(stateSnapshot);
    expect(JSON.stringify(events)).toBe(eventsSnapshot);
  });
});

describe("project: predictions, justifications and questions", () => {
  it("records a prediction with the literal span as its text", () => {
    const events = [
      event("u1", "user.utterance", { text: "I think it goes up" }),
      event("i1", "interpretation.made", {
        utteranceId: "u1",
        intent: "prediction",
        prediction: { kind: "direction", value: "up", span: "I think it goes up" },
      }),
    ];
    const state = project(EMPTY_PROJECTION, events, NO_UTTERANCES);
    expect(entriesOf(state, "prediction")).toEqual([
      expect.objectContaining({ sourceEventId: "i1", text: "I think it goes up", closedBy: null }),
    ]);
  });

  it("records a justification with its first claim as its text", () => {
    const events = [
      event("i1", "interpretation.made", {
        utteranceId: "u1",
        intent: "justification",
        justification: { claims: [{ text: "more rectangles, so it gets closer", span: "x" }] },
      }),
    ];
    const state = project(EMPTY_PROJECTION, events, NO_UTTERANCES);
    expect(entriesOf(state, "justification")[0]?.text).toBe("more rectangles, so it gets closer");
  });
});

describe("project: questions and explanations", () => {
  it("keeps a question pending until a later prediction in the same session answers it", () => {
    const events = [
      event("i1", "interpretation.made", { utteranceId: "u1", intent: "question" }),
      event("i2", "interpretation.made", {
        utteranceId: "u2",
        intent: "prediction",
        prediction: { kind: "direction", value: "up", span: "up" },
      }),
    ];
    const state = project(EMPTY_PROJECTION, events, NO_UTTERANCES);
    expect(entriesOf(state, "question")[0]?.closedBy).toBe("i2");
  });

  it("does not let a prediction in another session close a question", () => {
    const events = [
      event("i1", "interpretation.made", { utteranceId: "u1", intent: "question" }, "s1"),
      event(
        "i2",
        "interpretation.made",
        { intent: "justification", justification: { claims: [] } },
        "s2",
      ),
    ];
    const state = project(EMPTY_PROJECTION, events, NO_UTTERANCES);
    expect(entriesOf(state, "question")[0]?.closedBy).toBeNull();
  });

  it("never resolves an explanation request", () => {
    const events = [
      event("i1", "interpretation.made", { utteranceId: "u1", request: "explanation" }),
      event("i2", "interpretation.made", {
        utteranceId: "u2",
        intent: "prediction",
        prediction: { kind: "direction", value: "up", span: "up" },
      }),
    ];
    const state = project(EMPTY_PROJECTION, events, NO_UTTERANCES);
    expect(entriesOf(state, "explanation")[0]?.closedBy).toBeNull();
  });

  it("reads the utterance text from an earlier batch through the lookup", () => {
    const lookup = {
      utteranceText: (id: string): string | undefined =>
        id === "u1" ? "why does it grow?" : undefined,
    };
    const state = project(
      EMPTY_PROJECTION,
      [event("i1", "interpretation.made", { utteranceId: "u1", intent: "question" })],
      lookup,
    );
    expect(entriesOf(state, "question")[0]?.text).toBe("why does it grow?");
  });

  it("truncates long text to the notebook limit", () => {
    const long = "x".repeat(NOTEBOOK_TEXT_MAX + 50);
    const events = [event("i1", "interpretation.made", { utteranceId: "u1", intent: "question" })];
    const state = project(EMPTY_PROJECTION, events, { utteranceText: () => long });
    expect(entriesOf(state, "question")[0]?.text).toHaveLength(NOTEBOOK_TEXT_MAX);
  });
});
