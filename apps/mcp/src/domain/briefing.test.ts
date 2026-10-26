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

it("keeps bounded source coverage available through local detours without changing evidence", () => {
  const at = "2026-10-25T12:00:00.000Z";
  const initial = createProject(
    { slug: "source", goal: "Understand the design and evaluation", locale: "en", mode: "learn" },
    at,
  );
  const project = applyRecord(
    initial,
    Array.from({ length: 7 }, (_, index) => ({
      kind: "coverage" as const,
      text: `Section ${String(index + 1)}: ${"detail ".repeat(50)}`,
      provenance: "aporia" as const,
      status: "introduced" as const,
    })),
    at,
  ).project;
  const before = structuredClone(project);
  const text = projectBriefing(project);
  expect(text).not.toContain("Section 1:");
  expect(text).not.toContain("Section 2:");
  for (let part = 3; part <= 7; part++) expect(text).toContain(`Section ${String(part)}:`);
  expect(text).toContain("latest 5 of 7");
  expect(text).toContain('aporia_project view "coverage"');
  expect(text).toContain("not a complete route or evidence of mastery");
  expect(text).not.toContain("detail ".repeat(50));
  expect(project).toEqual(before);
  expect(project.coverage).toHaveLength(7);
});
