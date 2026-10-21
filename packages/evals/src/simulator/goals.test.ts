import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../paths";
import { goalFor, loadGoals, parseGoals, placeholderGoal, type Goal } from "./goals";
import { personaOf } from "./persona";

describe("parseGoals", () => {
  it("accepts goals in English, with Spanish defaulting to English", () => {
    expect(
      parseGoals({
        goals: [
          { id: "g1", text: { en: "Understand a rule" } },
          { id: "g2", text: { en: "Compare two cases", es: "Comparar dos casos" } },
        ],
      }),
    ).toEqual([
      { id: "g1", text: { en: "Understand a rule", es: "Understand a rule" } },
      { id: "g2", text: { en: "Compare two cases", es: "Comparar dos casos" } },
    ]);
  });

  it("accepts an empty list", () => {
    expect(parseGoals({ goals: [] })).toEqual([]);
  });

  it("rejects a missing list, an empty id and an empty English text, naming each path", () => {
    expect(() => parseGoals({})).toThrow(/goals file is invalid: goals/);
    expect(() => parseGoals({ goals: [{ id: "", text: { en: "x" } }] })).toThrow(/goals\.0\.id/);
    expect(() => parseGoals({ goals: [{ id: "g", text: { en: "" } }] })).toThrow(
      /goals\.0\.text\.en/,
    );
  });
});

describe("loadGoals", () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "aporia-goals-"));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("reads and validates a YAML goals file", async () => {
    const file = join(dir, "goals.yaml");
    await writeFile(file, "goals:\n  - id: g1\n    text:\n      en: Explain the idea\n", "utf8");
    expect(await loadGoals(file)).toEqual([
      { id: "g1", text: { en: "Explain the idea", es: "Explain the idea" } },
    ]);
  });

  it("reads the shipped goals file, which is parametric and empty", async () => {
    expect(await loadGoals(join(CONTRACTS_DIR, "evals", "simulator", "goals.yaml"))).toEqual([]);
  });
});

describe("placeholderGoal", () => {
  it("names the persona and mode, never a subject", () => {
    const persona = personaOf({ seed: 1, index: 0 });
    const goal = placeholderGoal(persona);
    expect(goal.id).toBe(`placeholder-${persona.id}`);
    expect(goal.text.en).toContain(persona.id);
    expect(goal.text.en).toContain(persona.mode);
  });
});

describe("goalFor", () => {
  const goals: Goal[] = [
    { id: "a", text: { en: "A", es: "A" } },
    { id: "b", text: { en: "B", es: "B" } },
  ];

  it("gives a placeholder for every persona when there are no goals", () => {
    const persona = personaOf({ seed: 1, index: 2 });
    expect(goalFor({ goals: [], persona })).toEqual(placeholderGoal(persona));
  });

  it("cycles the given goals by persona index", () => {
    const ids = [0, 1, 2, 3].map(
      (index) => goalFor({ goals, persona: personaOf({ seed: 1, index }) }).id,
    );
    expect(ids).toEqual(["a", "b", "a", "b"]);
  });
});
