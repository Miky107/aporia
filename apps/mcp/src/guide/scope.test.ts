import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  BEGIN_DESCRIPTION,
  LATER,
  NOT_FOR,
  PRODUCT_DESCRIPTION,
  SCOPE_LEAD,
  SKILL_DESCRIPTION,
  USE_WHEN,
} from "./scope.js";

const SCOPE_DOC = readFileSync(
  join(fileURLToPath(import.meta.url), "..", "..", "..", "..", "..", "docs", "SCOPE.md"),
  "utf8",
);
const SURFACES = [PRODUCT_DESCRIPTION, SKILL_DESCRIPTION, SCOPE_LEAD, BEGIN_DESCRIPTION];

describe("scope contract", () => {
  // agentskills.io caps a description at 1024 characters; hosts list every skill's description at startup.
  it("keeps the Skill description short and in the third person", () => {
    expect(SKILL_DESCRIPTION.length).toBeLessThanOrEqual(800);
    expect(SKILL_DESCRIPTION).toMatch(/^Guides /);
    const unquoted = SKILL_DESCRIPTION.replace(/"[^"]*"/g, "");
    expect(unquoted).not.toMatch(/\b(I|you|your)\b/);
  });

  it("leaves reminders and to-dos out in every surface", () => {
    expect(NOT_FOR).toContain("reminders or to-dos");
    expect(SKILL_DESCRIPTION).toContain(NOT_FOR);
    expect(SCOPE_LEAD).toContain(NOT_FOR);
  });

  it("generates the begin description from the exclusions, with a closing offer that names no tool", () => {
    expect(BEGIN_DESCRIPTION).toContain(NOT_FOR);
    for (const item of [
      "study plans or schedules",
      "spaced review",
      "quizzes on saved notes",
      "mastery tracking",
    ])
      expect(NOT_FOR).toContain(item);
    expect(BEGIN_DESCRIPTION).toContain(LATER);
    expect(LATER).not.toMatch(/plugin|aporia|mnemo|chiron/i);
    const learn = readFileSync(
      join(fileURLToPath(import.meta.url), "..", "..", "..", "playbooks", "modes", "learn.md"),
      "utf8",
    );
    expect(learn).toContain(LATER);
  });

  it("says what the skill is for, with no text in another human language", () => {
    for (const text of [...SURFACES, SCOPE_DOC]) expect(text).not.toMatch(/[áéíóúñ¿¡]/i);
    expect(SKILL_DESCRIPTION).toContain(USE_WHEN);
    expect(SCOPE_LEAD).toContain(
      "signals confusion, or asks for depth or a visual, about one thing now",
    );
  });

  it("names no other plugin", () => {
    for (const text of [...SURFACES, SCOPE_DOC]) expect(text).not.toMatch(/mnemo|chiron/i);
  });

  it("is the contract docs/SCOPE.md states", () => {
    expect(SCOPE_DOC).toContain(SKILL_DESCRIPTION);
    expect(SCOPE_DOC).toContain(SCOPE_LEAD);
  });
});
