import { expect, it } from "vitest";
import { projectBriefing } from "./briefing.js";
import { createProject } from "./project.js";
import { switchMode } from "./modes.js";
import { applyRecord } from "./record.js";
import type { Mode } from "./types.js";

it("abbreviates long mode histories without inventing a different origin", () => {
  const at = "2026-10-22T12:00:00.000Z";
  let project = createProject(
    { slug: "history", goal: "Understand and build", locale: "en", mode: "learn" },
    at,
  );
  const modes: Mode[] = ["discover", "create", "build", "diagnose"];
  for (const mode of modes)
    project = switchMode(project, { mode, reason: `Work now requires ${mode}` }, at);
  const before = structuredClone(project);
  const text = projectBriefing(project);
  expect(text).toContain("started learning");
  expect(text).toContain("Work now requires diagnose");
  expect(text).not.toContain("started creating");
  expect(text).toContain("Timeline abbreviated");
  expect(project).toEqual(before);
  expect(project.modeHistory).toHaveLength(5);
});

it("states what happened to concepts with record ids and makes no claim of mastery", () => {
  const at = "2026-10-25T12:00:00.000Z";
  const initial = createProject(
    { slug: "source", goal: "Understand the design and evaluation", locale: "en", mode: "learn" },
    at,
  );
  const project = applyRecord(
    initial,
    [
      {
        kind: "evidence",
        text: "Explains the trade-off",
        quote: "it is slower because it checks twice",
        provenance: "person",
        concept: "Two-phase commit",
        evidenceType: "justify",
        status: "self-explained",
        assistance: "guided",
      },
    ],
    at,
  ).project;
  const text = projectBriefing(project);
  expect(text).toContain("Two-phase commit: self-explained (n1)");
  expect(text).toContain("not a measure of understanding");
  expect(text).not.toMatch(/coverage|consolidated|review/i);
});
