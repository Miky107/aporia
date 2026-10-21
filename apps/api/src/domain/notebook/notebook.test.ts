import { describe, expect, it } from "vitest";
import type { NotebookEntry } from "./entry.js";
import { lineOf, nodeIdFor, sectionsOf, sortOldestFirst } from "./notebook.js";

const T = (minute: number): Date => new Date(Date.UTC(2026, 9, 20, 9, minute));

function entry(
  overrides: Partial<NotebookEntry> & Pick<NotebookEntry, "kind" | "sourceEventId">,
): NotebookEntry {
  return {
    sessionId: "s1",
    threadId: "t1",
    createdAt: T(0),
    momentId: null,
    text: "",
    closedBy: null,
    ...overrides,
  };
}

describe("sectionsOf", () => {
  it("shows open pins as discovered and leaves closed pins out", () => {
    const entries = [
      entry({ kind: "pin", sourceEventId: "p1", momentId: "m1", text: "Figure 1" }),
      entry({ kind: "pin", sourceEventId: "p2", momentId: "m2", text: "Figure 2", closedBy: "e9" }),
    ];
    expect(sectionsOf(entries).discovered.map((item) => item.sourceEventId)).toEqual(["p1"]);
  });

  it("keeps open and worked-through questions in pending, in thread order", () => {
    const entries = [
      entry({ kind: "question", sourceEventId: "q1", text: "why?" }),
      entry({ kind: "question", sourceEventId: "q2", text: "what?", closedBy: "i2" }),
    ];
    const pending = sectionsOf(entries).pending;
    expect(pending.map((item) => item.sourceEventId)).toEqual(["q1", "q2"]);
    expect(pending.map((item) => item.closedBy !== null)).toEqual([false, true]);
  });

  it("keeps explanations in their own section, oldest first, even when read out of order", () => {
    const entries = [
      entry({ kind: "explanation", sourceEventId: "e2", createdAt: T(5), text: "later" }),
      entry({ kind: "explanation", sourceEventId: "e1", createdAt: T(1), text: "earlier" }),
    ];
    const sections = sectionsOf(entries);
    expect(sections.explanations.map((item) => item.text)).toEqual(["earlier", "later"]);
    expect(sections.discovered).toEqual([]);
    expect(sections.pending).toEqual([]);
  });

  it("does not show predictions or justifications", () => {
    const entries = [
      entry({ kind: "prediction", sourceEventId: "i1", text: "up" }),
      entry({ kind: "justification", sourceEventId: "i1", text: "closer" }),
    ];
    const sections = sectionsOf(entries);
    expect(sections.discovered).toEqual([]);
    expect(sections.pending).toEqual([]);
    expect(sections.explanations).toEqual([]);
  });
});

describe("sortOldestFirst", () => {
  it("breaks ties on the same instant by source event id", () => {
    const entries = [
      entry({ kind: "explanation", sourceEventId: "b", createdAt: T(1) }),
      entry({ kind: "explanation", sourceEventId: "a", createdAt: T(1) }),
    ];
    expect(sortOldestFirst(entries).map((item) => item.sourceEventId)).toEqual(["a", "b"]);
  });

  it("does not reorder the input", () => {
    const entries = [entry({ kind: "explanation", sourceEventId: "b", createdAt: T(2) })];
    sortOldestFirst(entries);
    expect(entries[0]?.sourceEventId).toBe("b");
  });
});

describe("nodeIdFor and lineOf", () => {
  it("uses the moment for figures and the event for questions", () => {
    expect(nodeIdFor(entry({ kind: "pin", sourceEventId: "p1", momentId: "m1" }))).toBe("m_m1");
    expect(nodeIdFor(entry({ kind: "question", sourceEventId: "q1" }))).toBe("q_q1");
  });

  it("builds a line with the resolved text and the node id", () => {
    const line = lineOf(entry({ kind: "pin", sourceEventId: "p1", momentId: "m1" }), "Figure 1");
    expect(line).toEqual({ text: "Figure 1", momentId: "m1", nodeId: "m_m1" });
  });
});
