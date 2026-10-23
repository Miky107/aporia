import { describe, expect, it } from "vitest";
import {
  activeFigure,
  activateFigure,
  continueProject,
  setFigureActivity,
} from "./continuation.js";
import { indexFigure } from "./figures.js";
import { nextLine } from "./nudges.js";
import { createProject } from "./project.js";
import { projectText } from "./snapshot.js";
import type { FigureVersion } from "./types.js";

const at = "2026-10-22T12:00:00.000Z";
const version = (figure: number): FigureVersion => ({
  figure,
  version: 1,
  title: `Figure ${String(figure)}`,
  spec: {},
  createdAt: at,
  question: "What changes?",
  revealed: false,
  trail: [],
  readouts: [],
  added: [],
  display: "inline",
});
const base = () =>
  indexFigure(
    indexFigure(
      createProject(
        { slug: "test", goal: "Understand a mechanism", mode: "learn", locale: "en" },
        at,
      ),
      version(1),
    ),
    version(2),
  );

describe("conversational continuation", () => {
  it("keeps only the current question in suggestions for old projects", () => {
    const p = base();
    expect(activeFigure(p)).toBe(2);
    expect(nextLine(p, { now: new Date(at) })).toContain("Fig. 2");
    expect(nextLine(p, { now: new Date(at) })).not.toContain("Fig. 1");
  });
  it("defers earlier work, closes it without deleting it, and reopens deliberately", () => {
    let p = activateFigure(base(), 1);
    expect(p.figures.map((f) => f.activity)).toEqual(["active", "deferred"]);
    p = setFigureActivity(p, { figure: 1, activity: "closed" });
    expect(nextLine(p, { now: new Date(at) })).toBeUndefined();
    expect(p.figures).toHaveLength(2);
    p = activateFigure(p, 2);
    expect(p.figures.map((f) => f.activity)).toEqual(["closed", "active"]);
    expect(indexFigure(p, version(1)).figures[0]?.activity).toBe("closed");
  });
  it("replaces a checkpoint and clears resolved guesses without changing evidence", () => {
    let p = continueProject(
      base(),
      {
        focus: "Inspect the output",
        outcome: "Explain the complete source and evaluate its claims",
        gap: "Which input matters?",
        figure: 2,
        returnTo: "Compare the alternatives",
        next: "Change one input",
        relation: "Input and output correspond",
      },
      at,
    );
    expect(projectText(p, "map")).toContain("Which input matters?");
    p = continueProject(p, { focus: "Compare alternatives", figure: null }, at);
    expect(p.continuation?.gap).toBeUndefined();
    expect(p.continuation?.outcome).toBe("Explain the complete source and evaluate its claims");
    expect(activeFigure(p)).toBeUndefined();
    expect(p.nodes).toEqual([]);
    expect(p.concepts).toEqual([]);
    expect(projectText(p, "map")).not.toContain("Which input matters?");
  });
  it("rejects missing figure references", () => {
    expect(() => continueProject(base(), { focus: "Inspect", figure: 9 }, at)).toThrow(
      /does not exist/,
    );
    expect(() => setFigureActivity(base(), { figure: 9, activity: "closed" })).toThrow(
      /missing figure/,
    );
  });
  it("allows a changed purpose without inventing an outcome for older checkpoints", () => {
    let p = continueProject(base(), { focus: "Inspect a prerequisite" }, at);
    expect(p.continuation?.outcome).toBeUndefined();
    p = continueProject(p, { focus: "Compare", outcome: "Understand the source" }, at);
    p = continueProject(p, { focus: "Design", outcome: "Build an alternative" }, at);
    expect(p.continuation?.outcome).toBe("Build an alternative");
  });
});
