import { DISCOVERY_POLICY } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { admittedMoves, advance, movesOf } from "../discovery/machine.js";
import {
  EngineSnapshotSchema,
  initialSnapshot,
  STATE_NAMES,
  type DiscoveryStateName,
  type EngineSnapshot,
} from "../discovery/snapshot.js";
import { compileExpression, type Scope } from "../engine/expr.js";
import { PLANNER_MOVES } from "../engine/moves.js";

/** A calm decision scope: a moment on screen, no safety issue, no pending question, no response yet. */
const quiet: Scope = {
  learner: { autonomy: "guided" },
  activity: { hasResponse: false },
  ladderRung: 0,
  safety: false,
  question: { pending: false },
  interpretation: { isPrediction: false },
  previous: { move: undefined },
  moment: { active: true },
  request: { figure: false, explains: false, any: false },
  stuckCounter: 0,
  verifier: "unknown",
};

const at = (state: DiscoveryStateName, over: Partial<EngineSnapshot> = {}): EngineSnapshot => ({
  state,
  turnsInState: 0,
  exitStep: 0,
  ...over,
});
const turn = (over: Scope): Scope => ({ ...quiet, ...over });

describe("discovery transitions (SPEC-05 §1, §6)", () => {
  it("a safety turn closes from any state", () => {
    expect(advance(at("explore"), turn({ safety: true })).state).toBe("close");
  });

  it("two stuck turns from elicit enter aporia at its first exit", () => {
    expect(advance(at("elicit"), turn({ stuckCounter: 2 }))).toEqual({
      state: "aporia",
      turnsInState: 0,
      exitStep: 0,
    });
  });

  it("aporia takes one exit per stuck turn and holds at the last one", () => {
    const steps: EngineSnapshot[] = [];
    let snapshot = at("aporia");
    for (let i = 0; i < 3; i++) {
      snapshot = advance(snapshot, turn({ stuckCounter: 2 }));
      steps.push(snapshot);
    }
    expect(steps.map((s) => s.exitStep)).toEqual([1, 2, 2]);
    expect(steps.map((s) => s.turnsInState)).toEqual([1, 2, 3]);
    expect(steps.every((s) => s.state === "aporia")).toBe(true);
  });

  it("aporia resolves to explore once the stuck counter clears", () => {
    expect(advance(at("aporia", { exitStep: 2 }), turn({ stuckCounter: 0 })).state).toBe("explore");
  });

  it("aporia resolves to explore after an explanation, even while still stuck", () => {
    expect(
      advance(
        at("aporia", { exitStep: 1 }),
        turn({ stuckCounter: 1, previous: { move: "explain" } }),
      ).state,
    ).toBe("explore");
  });

  it("without a figure on screen the machine orients", () => {
    expect(advance(at("explore"), turn({ moment: { active: false } })).state).toBe("orient");
    expect(advance(at("close"), turn({ moment: { active: false } })).state).toBe("orient");
  });

  it("a pending question is answered by elicitation", () => {
    expect(advance(at("orient"), turn({ question: { pending: true } })).state).toBe("elicit");
  });
});

describe("discovery transitions after a response (SPEC-05 §1)", () => {
  it("a response to a decided prediction moves elicit to contrast", () => {
    expect(
      advance(at("elicit"), turn({ activity: { hasResponse: true }, verifier: "match" })).state,
    ).toBe("contrast");
  });

  it("a response after contrast moves to consolidate", () => {
    expect(advance(at("contrast"), turn({ activity: { hasResponse: true } })).state).toBe(
      "consolidate",
    );
  });

  it("consolidate closes after one more turn and not before", () => {
    expect(advance(at("consolidate"), turn({}))).toEqual({
      state: "consolidate",
      turnsInState: 1,
      exitStep: 0,
    });
    expect(advance(at("consolidate", { turnsInState: 1 }), turn({})).state).toBe("close");
  });

  it("a figure on screen reopens exploration from close", () => {
    expect(advance(at("close"), turn({})).state).toBe("explore");
  });

  it("when no transition fires the state stays and the turn is counted", () => {
    expect(advance(at("contrast", { turnsInState: 4 }), turn({}))).toEqual({
      state: "contrast",
      turnsInState: 5,
      exitStep: 0,
    });
  });
});

describe("discovery moves and contract", () => {
  it("every move a state declares is a planner move", () => {
    for (const state of STATE_NAMES) {
      for (const exitStep of [0, 1, 2]) {
        for (const move of movesOf(at(state, { exitStep }))) expect(PLANNER_MOVES).toContain(move);
      }
    }
  });

  it("aporia admits the exit at its current step", () => {
    expect(admittedMoves(at("aporia", { exitStep: 0 }))).toEqual(["shift_scene", "teach"]);
    expect(admittedMoves(at("aporia", { exitStep: 2 }))).toEqual(["hint", "reflect_back"]);
  });

  it("every transition condition compiles and names declared states only", () => {
    for (const t of DISCOVERY_POLICY.transitions) {
      expect(() => compileExpression(t.when)).not.toThrow();
      expect(STATE_NAMES).toContain(t.to);
      if (t.from !== "*") for (const from of t.from) expect(STATE_NAMES).toContain(from);
    }
  });

  it("starts in orient and round-trips through its schema", () => {
    expect(initialSnapshot()).toEqual({ state: "orient", turnsInState: 0, exitStep: 0 });
    expect(EngineSnapshotSchema.safeParse(initialSnapshot()).success).toBe(true);
    expect(
      EngineSnapshotSchema.safeParse({ state: "nowhere", turnsInState: 0, exitStep: 0 }).success,
    ).toBe(false);
  });
});
