import { STANCE_RULES } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { decide } from "../engine/decide.js";
import { engineStep } from "../loop/discovery-step.js";
import { EMPTY_THREAD, reduceContext } from "../ports/memory-context.js";
import {
  chosenStance,
  nextStance,
  pendingStance,
  stanceChanged,
  stancePolicy,
  type StanceMemory,
  type ThreadMode,
} from "../stance/stance.js";
import { interpretationOf } from "../testing/index.js";

const inferred = (mode: ThreadMode): StanceMemory => ({
  mode,
  source: "inferred",
  confidence: 0.8,
  streak: 0,
});
const read = (mode: ThreadMode, confidence: number) => ({ mode, confidence });
const utterance = { clientSeq: 0, lang: "en", modality: "text", text: "x" } as const;

describe("nextStance", () => {
  it("adopts the first confident reading of a new thread and waits below adoptAt", () => {
    const pending = pendingStance("learn");
    expect(nextStance(pending, read("debug", STANCE_RULES.adoptAt)).mode).toBe("debug");
    expect(nextStance(pending, read("debug", STANCE_RULES.adoptAt - 0.1))).toEqual(pending);
  });

  it("switches at once only on a reading at switchNowAt", () => {
    const next = nextStance(inferred("learn"), read("research", STANCE_RULES.switchNowAt));
    expect(next).toMatchObject({ mode: "research", source: "inferred", streak: 0 });
  });

  it("needs switchAfter readings in a row at switchAt before it moves", () => {
    let stance = inferred("learn");
    for (let turn = 1; turn < STANCE_RULES.switchAfter; turn += 1) {
      stance = nextStance(stance, read("studio", STANCE_RULES.switchAt));
      expect(stance).toMatchObject({ mode: "learn", candidate: "studio", streak: turn });
    }
    expect(nextStance(stance, read("studio", STANCE_RULES.switchAt)).mode).toBe("studio");
  });

  it("does not flap: a weak or agreeing reading breaks the challenger's run", () => {
    const building = nextStance(inferred("learn"), read("studio", STANCE_RULES.switchAt));
    expect(nextStance(building, read("studio", STANCE_RULES.switchAt - 0.1))).toMatchObject({
      mode: "learn",
      streak: 0,
    });
    expect(nextStance(building, read("learn", 0.7)).candidate).toBeUndefined();
  });

  it("keeps everything as it was when the turn reads no stance", () => {
    const building = nextStance(inferred("learn"), read("studio", STANCE_RULES.switchAt));
    expect(nextStance(building, undefined)).toBe(building);
  });

  it("keeps the person's choice whatever the readings say, until they hand it back", () => {
    const chosen = chosenStance(inferred("learn"), "debug");
    expect(nextStance(chosen, read("research", 0.99))).toBe(chosen);
    const handed = chosenStance(chosen, "auto");
    expect(handed).toMatchObject({ mode: "debug", source: "inferred" });
    expect(nextStance(handed, read("research", 0.99)).mode).toBe("research");
  });

  it("reports a change of stance or the first reading, never a settled turn", () => {
    const pending = pendingStance("learn");
    expect(stanceChanged(pending, inferred("learn"))).toBe(true);
    expect(stanceChanged(inferred("learn"), inferred("learn"))).toBe(false);
    expect(stanceChanged(inferred("learn"), inferred("debug"))).toBe(true);
  });
});

const movesIn = (mode: ThreadMode, intent: string, extra: object = {}): readonly string[] => {
  const decision = decide({
    interpretation: interpretationOf({ intent, ...extra } as never) as never,
    utterance,
    state: { ...EMPTY_THREAD("t"), mode },
  });
  return decision.kind === "plan" ? decision.constraints.allowedMoves : [];
};

describe("moves per stance", () => {
  it("makes answer and note_on_work first-class in studio and debug", () => {
    for (const mode of ["studio", "debug"] as const) {
      expect(movesIn(mode, "justification")).toEqual(
        expect.arrayContaining(["answer", "note_on_work"]),
      );
    }
  });

  it("never asks for a prediction in studio or research", () => {
    for (const mode of ["studio", "research"] as const) {
      expect(movesIn(mode, "question")).not.toContain("elicit_prediction");
    }
    expect(stancePolicy("practice").widen).toContain("elicit_prediction");
  });

  it("hides the answer behind a prediction only in learn and practice", () => {
    for (const mode of ["learn", "practice", "studio", "research", "debug"] as const) {
      const p = stancePolicy(mode);
      expect(p.predictFirst).toBe(mode === "learn" || mode === "practice");
      expect(p.hiddenAnswer).toBe(p.predictFirst);
    }
  });

  it("does not widen a safety reading", () => {
    expect(movesIn("studio", "unsafe")).not.toContain("answer");
  });

  it("lets the stance admit its own moves where the discovery state allows them", () => {
    const input = {
      interpretation: interpretationOf({ intent: "justification" }) as never,
      utterance,
      state: { ...EMPTY_THREAD("t"), mode: "studio" },
    };
    const step = engineStep(input, decide(input), {
      state: "orient",
      turnsInState: 0,
      exitStep: 0,
    });
    expect(step.engine.state).toBe("orient");
    expect(step.decision.kind === "plan" && step.decision.constraints.allowedMoves).toContain(
      "note_on_work",
    );
  });
});

describe("stance context event", () => {
  it("moves the thread mode and keeps the choice in the engine snapshot", () => {
    const state = reduceContext(EMPTY_THREAD("t"), {
      kind: "stance",
      stance: chosenStance(pendingStance("learn"), "research"),
    });
    expect(state.mode).toBe("research");
    expect(state.engine?.stance).toMatchObject({ mode: "research", source: "person" });
  });

  it("starts an empty thread in the default stance", () => {
    expect(EMPTY_THREAD("t").mode).toBe("learn");
  });
});
