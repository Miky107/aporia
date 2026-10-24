import { expect, it } from "vitest";
import { projectBriefing } from "./briefing.js";
import { createProject } from "./project.js";
import { switchMode } from "./modes.js";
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
