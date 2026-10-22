import { describe, expect, it } from "vitest";
import { nextLine } from "./nudges.js";
import { createProject } from "./project.js";
import { applyRecord } from "./record.js";
import { transitionNudges } from "./transitions.js";
import type { Mode, ProjectFile } from "./types.js";

const AT = "2026-10-21T12:00:00.000Z";
const NOW = new Date(AT);

const start = (mode: Mode): ProjectFile =>
  createProject({ slug: "p", goal: "g", mode, locale: "en" }, AT);

const moveTo = (p: ProjectFile, mode: Mode, reason: string): ProjectFile =>
  applyRecord(p, [{ kind: "mode", mode, text: reason, quote: "q", provenance: "person" }], AT)
    .project;

describe("transition nudges", () => {
  it("say nothing before any switch", () => {
    expect(transitionNudges(start("diagnose"))).toEqual([]);
  });

  it("after diagnose → learn, name the gap and the way back, in the Next line", () => {
    const p = moveTo(start("diagnose"), "learn", "the person does not know what a closure is");
    const expected =
      "the gap that sent the work to learning was: the person does not know what a closure is; return to diagnosing when it is closed";
    expect(transitionNudges(p)).toEqual([expected]);
    expect(nextLine(p, { now: NOW })).toBe(`Next, if it fits: ${expected}.`);
  });

  it("give each target its own option", () => {
    expect(transitionNudges(moveTo(start("learn"), "discover", "is it new"))[0]).toContain(
      "testable answer",
    );
    expect(transitionNudges(moveTo(start("build"), "diagnose", "it breaks"))[0]).toContain(
      "take what it shows back to building",
    );
    expect(transitionNudges(moveTo(start("diagnose"), "build", "root rot"))[0]).toContain(
      "check it against the symptoms",
    );
    expect(transitionNudges(moveTo(start("learn"), "build", "a rig to test it"))[0]).toContain(
      "what learning left open",
    );
    expect(transitionNudges(moveTo(start("learn"), "create", "a story"))).toEqual([]);
  });

  it("on a return, point back to what was left open there", () => {
    const p = moveTo(moveTo(start("diagnose"), "learn", "a gap"), "diagnose", "closed");
    expect(transitionNudges(p)).toEqual([
      "back to diagnosing after learning; pick up what was left open there",
    ]);
  });
});

it("does not send a researcher back to studying after their intent changes", () => {
  const p = moveTo(start("learn"), "discover", "the paper is understood; formulate a hypothesis");
  expect(transitionNudges(p)[0]).toContain("follow the research goal");
  expect(transitionNudges(p)[0]).not.toContain("return to learning");
});
