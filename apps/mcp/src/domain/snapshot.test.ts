import { describe, expect, it } from "vitest";
import { createProject } from "./project.js";
import { applyRecord } from "./record.js";
import { dueConcepts, nodesFor, projectText, snapshotOf } from "./snapshot.js";

const AT = "2026-01-01T00:00:00.000Z";
const { project } = applyRecord(
  createProject({ slug: "ohm", goal: "Ohm's law", mode: "learn", locale: "en" }, AT),
  [
    { kind: "hypothesis", text: "the current drops", provenance: "person", status: "open" },
    { kind: "decision", text: "measure with 2 resistors", provenance: "person" },
    { kind: "concept", text: "Ohm's law", provenance: "person", status: "seen", quote: "V = IR" },
    {
      kind: "evidence",
      text: "solved it",
      provenance: "person",
      concept: "Ohm's law",
      evidenceType: "solve",
    },
    { kind: "misconception", text: "R has no effect", provenance: "person", concept: "Ohm's law" },
    { kind: "coverage", text: "Ch. 1", provenance: "source", status: "introduced" },
  ],
  AT,
);

describe("snapshot", () => {
  it("filters nodes by view", () => {
    expect(nodesFor(project, "hypotheses").map((n) => n.kind)).toEqual(["hypothesis"]);
    expect(nodesFor(project, "decisions").map((n) => n.kind)).toEqual(["decision"]);
    expect(nodesFor(project, "coverage")).toEqual([]);
    expect(nodesFor(project, "map").length).toBeGreaterThan(2);
  });

  it("builds the widget snapshot", () => {
    const s = snapshotOf(project, "map");
    expect(s.concepts[0]).toMatchObject({ title: "Ohm's law", status: "seen", quote: "V = IR" });
    expect(s.nextReview?.concept).toBe("Ohm's law");
    expect(s.coverage).toEqual([{ section: "Ch. 1", marks: ["introduced"] }]);
  });

  it("lists due concepts", () => {
    expect(dueConcepts(project, new Date("2026-03-01"))).toHaveLength(1);
    expect(dueConcepts(project, new Date("2026-01-01"))).toHaveLength(0);
  });

  it("writes a short text for the model", () => {
    const text = projectText(project, "map");
    expect(text).toContain("Ohm's law [seen]");
    expect(text).toContain("open misconceptions: R has no effect");
    expect(text).toContain("Ch. 1: introduced");
    expect(projectText(project, "coverage")).not.toContain("Nodes");
  });
});
