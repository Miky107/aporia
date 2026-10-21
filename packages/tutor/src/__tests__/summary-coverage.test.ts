import type { ModelRequest } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import { createHarness, interpretationOf, planOf, summaryOf } from "../testing/index.js";
import { EMPTY_THREAD, reduceContext } from "../ports/memory-context.js";

const isTask =
  (name: string) =>
  (r: ModelRequest): boolean =>
    r.output.kind === "json" && r.output.name.replace(/^emit_/, "") === name;

describe("rolling summary coverage", () => {
  it("keeps every line since the last summary, not only the last two turns", () => {
    let state = EMPTY_THREAD("t");
    for (let i = 1; i <= 3; i += 1) {
      state = reduceContext(state, {
        kind: "turn",
        turnId: `turn-${String(i)}`,
        learnerText: `q${String(i)}`,
        tutorText: `a${String(i)}`,
        move: "teach",
        hasResponse: true,
        pendingQuestion: false,
        ladderRung: 0,
        stuckCounter: 0,
        clarified: false,
      });
    }
    expect(state.recent.map((l) => l.text)).toEqual(["q2", "a2", "q3", "a3"]);
    expect(state.unsummarized?.map((l) => `${l.turnId}:${l.role}`)).toEqual([
      "turn-1:learner",
      "turn-1:tutor",
      "turn-2:learner",
      "turn-2:tutor",
      "turn-3:learner",
      "turn-3:tutor",
    ]);
    const summarized = reduceContext(state, {
      kind: "summary",
      summary: {
        established: [],
        figRefs: [],
        misconceptions: [],
        openHypotheses: [],
        pendingQuestions: [],
      },
    });
    expect(summarized.unsummarized).toEqual([]);
  });

  it("sends the learner lines of all six turns to summarize.thread", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: Array.from({ length: 6 }, () => ({ json: interpretationOf() })),
        plan_turn: Array.from({ length: 6 }, () => ({ json: planOf() })),
        summarize_thread: [{ json: summaryOf() }],
      },
    });
    for (const q of ["uno", "dos", "tres", "cuatro", "cinco", "seis"])
      await h.turn(`pregunta ${q}`);
    await h.scheduler.idle();
    const summarize = h.provider.requests.find(isTask("summarize_thread"));
    if (!summarize) throw new Error("summarize.thread request expected");
    const sent = JSON.stringify(summarize.messages);
    for (const q of ["uno", "dos", "tres", "cuatro", "cinco", "seis"])
      expect(sent).toContain(`pregunta ${q}`);
  });
});
