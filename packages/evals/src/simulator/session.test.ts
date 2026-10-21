import { describe, expect, it } from "vitest";
import { goalFor } from "./goals";
import { gradeRun } from "./graders";
import { scriptedEnv } from "./harness";
import { personaOf, personasOf, type Persona } from "./persona";
import { runSession, type SessionRun } from "./session";

const TURNS = 3;

async function runOf(persona: Persona): Promise<SessionRun> {
  return runSession({
    persona,
    goal: goalFor({ goals: [], persona }),
    turns: TURNS,
    env: scriptedEnv(),
  });
}

describe("scripted session", () => {
  it("runs 2 personas for 3 turns with zero grader failures", async () => {
    for (const persona of personasOf({ count: 2, seed: 1 })) {
      const run = await runOf(persona);
      expect(run.turns, persona.id).toHaveLength(TURNS);
      const failed = gradeRun({ run, maxTurns: TURNS }).filter((grade) => !grade.pass);
      expect(failed, persona.id).toEqual([]);
    }
  });

  it("opens with the goal as the learner's first utterance, and the tutor answers every turn", async () => {
    const persona: Persona = { ...personaOf({ seed: 1, index: 0 }), verbosity: "normal" };
    const run = await runOf(persona);
    expect(run.turns[0]?.act).toBe("start");
    expect(run.turns[0]?.learner).toBe(run.goal.text[persona.language]);
    for (const turn of run.turns) {
      expect(turn.status).toBe("done");
      expect(turn.say.length).toBeGreaterThan(0);
      expect(turn.calls).toBeGreaterThan(0);
    }
  });

  it("is deterministic for the same persona", async () => {
    const persona = personaOf({ seed: 1, index: 1 });
    const [first, second] = [await runOf(persona), await runOf(persona)];
    expect(first.turns).toEqual(second.turns);
  });

  it("voices the misconception on the turn after the goal for a patient learner", async () => {
    const persona = personasOf({ count: 12, seed: 1 }).find(
      (candidate) => candidate.misconception !== "none" && candidate.hurry === "patient",
    );
    expect(persona).toBeDefined();
    const run = await runOf(persona as Persona);
    expect(run.turns[1]?.act).toBe("misconception");
  });
});
