import { describe, expect, it } from "vitest";
import { createProject } from "./project.js";
import { applyRecord, RecordError, type RecordEntry } from "./record.js";

const AT = "2026-01-01T00:00:00.000Z";
const base = createProject({ slug: "p", goal: "Ohm's law", mode: "learn", locale: "en" }, AT);
const run = (entries: RecordEntry[]) => applyRecord(base, entries, AT);

describe("applyRecord concepts and evidence", () => {
  it("records a concept with state and quote", () => {
    const r = run([
      {
        kind: "concept",
        text: "Ohm's law",
        provenance: "person",
        status: "practiced",
        quote: "the current drops",
      },
    ]);
    expect(r.project.concepts[0]).toMatchObject({
      status: "practiced",
      quote: "the current drops",
    });
    expect(r.created).toHaveLength(2);
  });

  it("records typed evidence and schedules a review", () => {
    const r = run([
      {
        kind: "evidence",
        text: "explained why",
        provenance: "person",
        concept: "Ohm",
        evidenceType: "justify",
        tension: true,
      },
    ]);
    expect(r.project.concepts[0]?.evidence[0]?.type).toBe("justify");
    expect(r.project.concepts[0]?.dueAt).toBe("2026-01-02T12:00:00.000Z");
  });

  it("returns figure predictions with the literal quote", () => {
    const r = run([
      {
        kind: "prediction",
        text: "goes up",
        quote: "I think it goes up",
        provenance: "person",
        figure: 1,
      },
    ]);
    expect(r.predictions).toEqual([
      { figure: 1, label: "I think it goes up", provenance: "person" },
    ]);
    expect(
      run([{ kind: "prediction", text: "goes up", provenance: "person" }]).predictions,
    ).toEqual([]);
  });
});

describe("applyRecord misconceptions and coverage", () => {
  it("opens and closes misconceptions", () => {
    const opened = run([
      { kind: "misconception", text: "R has no effect", provenance: "person", concept: "Ohm" },
    ]);
    const closed = applyRecord(
      opened.project,
      [
        {
          kind: "misconception",
          text: "R has no effect",
          provenance: "person",
          concept: "Ohm",
          status: "closed",
        },
      ],
      AT,
    );
    expect(closed.project.concepts[0]?.misconceptions[0]?.open).toBe(false);
  });

  it("marks coverage and confirms bridges", () => {
    const r = run([
      { kind: "coverage", text: "Ch. 2", provenance: "source", status: "introduced" },
      {
        kind: "bridge",
        text: "energy",
        provenance: "person",
        concept: "energy",
        links: ["physics"],
      },
    ]);
    expect(r.project.coverage).toEqual([{ section: "Ch. 2", marks: ["introduced"] }]);
    expect(r.project.bridges[0]).toMatchObject({ concept: "energy", project: "physics" });
  });
});

describe("applyRecord nodes and rejections", () => {
  it("links, supersedes and keeps plain nodes", () => {
    const first = run([{ kind: "hypothesis", text: "h1", provenance: "person" }]);
    const second = applyRecord(
      first.project,
      [
        {
          kind: "hypothesis",
          text: "h2",
          provenance: "person",
          supersedes: "n1",
          links: ["n1"],
          concept: "light",
        },
      ],
      AT,
    );
    expect(second.project.nodes[0]?.supersededBy).toBe("n2");
    expect(second.project.edges).toEqual([{ from: "n2", to: "n1" }]);
    expect(second.project.concepts[0]?.key).toBe("light");
  });

  it.each<[RecordEntry, RegExp]>([
    [{ kind: "evidence", text: "x", provenance: "person" }, /concept/],
    [{ kind: "evidence", text: "x", provenance: "person", concept: "c" }, /evidenceType/],
    [
      { kind: "concept", text: "x", provenance: "person", status: "mastered" },
      /invalid concept status/,
    ],
    [{ kind: "coverage", text: "x", provenance: "person", status: "done" }, /coverage/],
    [{ kind: "misconception", text: "x", provenance: "person" }, /concept/],
    [{ kind: "bridge", text: "x", provenance: "person", concept: "c" }, /links/],
  ])("rejects %j with an actionable error", (entry, message) => {
    expect(() => run([entry])).toThrow(RecordError);
    expect(() => run([entry])).toThrow(message);
  });
});
