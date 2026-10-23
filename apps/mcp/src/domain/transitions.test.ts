import { describe, expect, it } from "vitest";
import { continueProject } from "./continuation.js";
import { nextLine } from "./nudges.js";
import { createProject } from "./project.js";
import { applyRecord } from "./record.js";
import { transitionNudges } from "./transitions.js";
import { MODE_NAMES, type Mode, type ProjectFile } from "./types.js";

const AT = "2026-10-21T12:00:00.000Z";
const start = (mode: Mode): ProjectFile =>
  createProject({ slug: "p", goal: "g", mode, locale: "en" }, AT);
const moveTo = (p: ProjectFile, mode: Mode, reason: string): ProjectFile =>
  applyRecord(p, [{ kind: "mode", mode, text: reason, quote: "q", provenance: "person" }], AT)
    .project;

describe("transition nudges", () => {
  it("say nothing before any switch", () => {
    expect(transitionNudges(start("diagnose"))).toEqual([]);
  });
  it("never invents a return obligation from any pair of modes", () => {
    for (const from of MODE_NAMES)
      for (const to of MODE_NAMES) {
        if (from === to) continue;
        const p = moveTo(start(from), to, "The person explicitly changed purpose");
        expect(transitionNudges(p).join(" ")).not.toContain("return");
        if (to !== "create")
          expect(nextLine(p, { now: new Date(AT) })).toContain(
            "The person explicitly changed purpose",
          );
      }
  });
  it("uses the current checkpoint and only its authored optional return point", () => {
    let p = moveTo(start("diagnose"), "learn", "An earlier gap");
    p = continueProject(p, { focus: "Inspect a concrete example", returnTo: "Test the cause" }, AT);
    expect(transitionNudges(p).join(" ")).toContain("Inspect a concrete example");
    expect(transitionNudges(p).join(" ")).not.toContain("An earlier gap");
    expect(transitionNudges(p)[1]).toBe(
      "optional return point, only while it fits the current goal: Test the cause",
    );
    p = continueProject(p, { focus: "Explore a new question" }, AT);
    expect(transitionNudges(p)).toHaveLength(1);
  });
  it("does not reactivate unfinished work merely because a mode was used before", () => {
    const p = moveTo(moveTo(start("diagnose"), "learn", "a gap"), "diagnose", "a new task");
    expect(transitionNudges(p).join(" ")).toContain("a new task");
    expect(transitionNudges(p).join(" ")).not.toContain("left open");
  });
});
