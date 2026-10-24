import { describe, expect, it } from "vitest";
import { createProject } from "./project.js";
import { applyRecord } from "./record.js";
import { dueConcepts, nodesFor, projectText, nodePage } from "./snapshot.js";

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

it("retrieves older records with stable cursors across appends", () => {
  const history = applyRecord(
    project,
    Array.from({ length: 45 }, (_, i) => ({
      kind: "source" as const,
      provenance: "source" as const,
      text: `Source ${String(i)}`,
    })),
    AT,
  ).project;
  const first = nodePage(history, "claims", { limit: 30 });
  expect(first.nodes).toHaveLength(30);
  const cursor = first.nextBefore;
  expect(cursor).toBeDefined();
  const older = nodePage(history, "claims", { before: cursor, limit: 30 });
  expect(older.nodes.some((node) => node.text === "Source 0")).toBe(true);
  expect(first.nodes.some((node) => older.nodes.some((prior) => prior.id === node.id))).toBe(false);
  const appended = applyRecord(
    history,
    [{ kind: "source", provenance: "source", text: "Later source" }],
    AT,
  ).project;
  expect(nodePage(appended, "claims", { before: cursor, limit: 30 }).nodes).toEqual(older.nodes);
  expect(() => nodePage(history, "claims", { before: "missing" })).toThrow("unknown node cursor");
});

it("retrieves replaced records only when explicitly requested", () => {
  const original = project.nodes.find((node) => node.kind === "hypothesis");
  if (!original) throw new Error("missing test hypothesis");
  const replaced = applyRecord(
    project,
    [
      {
        kind: "hypothesis",
        provenance: "person",
        text: "Corrected claim",
        supersedes: original.id,
      },
    ],
    AT,
  ).project;
  expect(nodesFor(replaced, "hypotheses")).not.toContainEqual(original);
  expect(nodePage(replaced, "hypotheses", { includeSuperseded: true }).nodes).toContainEqual(
    expect.objectContaining({ id: original.id }),
  );
  expect(
    projectText(
      replaced,
      "hypotheses",
      nodePage(replaced, "hypotheses", { includeSuperseded: true }),
    ),
  ).toContain("superseded by");
});

describe("snapshot", () => {
  it("filters nodes by view", () => {
    expect(nodesFor(project, "hypotheses").map((n) => n.kind)).toEqual(["hypothesis"]);
    expect(nodesFor(project, "decisions").map((n) => n.kind)).toEqual(["decision"]);
    expect(nodesFor(project, "coverage")).toEqual([]);
    expect(nodesFor(project, "map").length).toBeGreaterThan(2);
  });

  it("tells the concept's words and its next review, for the agent to say", () => {
    const text = projectText(project, "map");
    expect(text).toContain('said: "V = IR"');
    expect(text).toMatch(/Ohm's law \[seen\].* · review \d{4}-\d{2}-\d{2}/);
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
