import { describe, expect, it } from "vitest";
import { narrowMoves } from "../discovery/narrow.js";
import type { EngineSnapshot } from "../discovery/snapshot.js";
import type { Decision, Facts } from "../engine/decide.js";
import { engineStep } from "../loop/discovery-step.js";
import { EMPTY_THREAD } from "../ports/memory-context.js";
import { createHarness, interpretationOf, momentOf, planOf, THREAD_ID } from "../testing/index.js";

const utterance = {
  clientSeq: 0,
  lang: "en",
  modality: "text",
  text: "What is an integral?",
} as const;
const state = EMPTY_THREAD("thread-1");
const at = (name: EngineSnapshot["state"]): EngineSnapshot => ({
  state: name,
  turnsInState: 0,
  exitStep: 0,
});

const facts: Facts = {
  verifier: "unknown",
  truth: undefined,
  pending: false,
  hasResponse: false,
  stuckCounter: 0,
  gapStreak: 0,
  ladderRung: 0,
  clarified: false,
};

describe("narrowMoves", () => {
  it("keeps only the moves that both decide and the state admit", () => {
    expect(narrowMoves(["teach", "hint", "close"], ["hint", "close", "reflect_back"])).toEqual([
      "hint",
      "close",
    ]);
  });

  it("falls back to decide's set when the state admits none of them", () => {
    expect(narrowMoves(["teach"], ["close"])).toEqual(["teach"]);
  });
});

describe("engineStep", () => {
  const input = {
    interpretation: interpretationOf({ intent: "question" }) as never,
    utterance,
    state,
  };

  it("leaves the machine where it stands on a clarify turn", () => {
    const clarify: Decision = {
      kind: "clarify",
      hint: undefined,
      facts: { ...facts, clarified: true },
    };
    expect(engineStep(input, clarify, at("elicit")).engine).toEqual(at("elicit"));
  });

  it("narrows a plan to what the state admits after one transition", () => {
    const step = engineStep(
      input,
      {
        kind: "plan",
        facts,
        constraints: {
          allowedMoves: ["teach", "answer", "close"],
          ladderRung: 0,
          stuckCounter: 0,
          gapStreak: 0,
          truthHidden: false,
        },
      },
      at("close"),
    );
    expect(step.engine.state).toBe("orient");
    expect(step.decision.kind === "plan" && step.decision.constraints.allowedMoves).toEqual([
      "teach",
      "answer",
      "close",
    ]);
  });

  it("does not narrow an explain decision", () => {
    const explain: Decision = {
      kind: "explain",
      facts,
      constraints: {
        allowedMoves: ["hint"],
        ladderRung: 4,
        stuckCounter: 2,
        gapStreak: 0,
        truthHidden: false,
      },
    };
    expect(engineStep(input, explain, at("explore")).decision).toEqual(explain);
  });
});

describe("engine snapshot in a turn", () => {
  it("persists the discovery position on the thread after a turn", async () => {
    const h = createHarness({
      anchor: momentOf(),
      state: { activeMomentId: momentOf().id },
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf() }],
      },
    });
    await h.turn("what does the area mean?");
    const thread = await h.context.load(THREAD_ID);
    expect(thread.engine?.state).toBe("explore");
  });
});
