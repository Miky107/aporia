import { describe, expect, it } from "vitest";
import { decide, type Decision } from "../engine/decide.js";
import { EMPTY_THREAD } from "../ports/memory-context.js";
import type { ThreadState } from "../domain/types.js";
import { functionSpec, interpretationOf } from "../testing/index.js";

const utterance = { clientSeq: 0, lang: "en", modality: "text", text: "so what?" } as const;
const notKnowing = interpretationOf({
  intent: "request_hint",
  request: "simpler",
  notKnowing: true,
});
const attempt = interpretationOf({ intent: "justification", notKnowing: false });

/** Feeds each decision's facts back into the thread state, as the turn loop does after settle. */
function run(
  turns: readonly ReturnType<typeof interpretationOf>[],
  options: { readonly anchor?: boolean } = {},
): Decision[] {
  let state: ThreadState = EMPTY_THREAD("thread-ladder");
  const out: Decision[] = [];
  for (const interpretation of turns) {
    const decision = decide({
      interpretation: interpretation as never,
      utterance,
      state,
      ...(options.anchor === true ? { anchorSpec: functionSpec() } : {}),
    });
    out.push(decision);
    state = {
      ...state,
      gapStreak: decision.facts.gapStreak,
      stuckCounter: decision.facts.stuckCounter,
    };
  }
  return out;
}

describe("help ladder under repeated not-knowing", () => {
  it("climbs one rung per turn of not-knowing and counts the streak", () => {
    const decisions = run([notKnowing, notKnowing, notKnowing, notKnowing]);
    expect(decisions.map((d) => d.facts.gapStreak)).toEqual([1, 2, 3, 4]);
    expect(decisions.map((d) => d.facts.ladderRung)).toEqual([1, 2, 3, 4]);
  });

  it("puts the streak and the rung in the constraints the planner receives", () => {
    const [, second] = run([notKnowing, notKnowing]);
    expect(second?.kind).toBe("plan");
    if (second?.kind !== "plan") return;
    expect(second.constraints).toMatchObject({ ladderRung: 2, gapStreak: 2 });
  });

  it("resets the streak when the learner attempts an answer", () => {
    const decisions = run([notKnowing, notKnowing, attempt]);
    expect(decisions[2]?.facts.gapStreak).toBe(0);
    expect(decisions[2]?.facts.ladderRung).toBe(0);
  });

  it("keeps the explicit hint request at one rung without a gap", () => {
    const [hint] = run([interpretationOf({ intent: "request_hint", request: "none" })]);
    expect(hint?.facts.ladderRung).toBe(1);
    expect(hint?.facts.gapStreak).toBe(0);
  });

  it("does not send a 'simpler' request to the mechanism explanation", () => {
    const [simpler] = run([interpretationOf({ intent: "question", request: "simpler" })], {
      anchor: true,
    });
    expect(simpler?.kind).toBe("plan");
  });

  it("still explains when asked to explain, once a figure anchors the turn", () => {
    const [explain] = run([interpretationOf({ intent: "question", request: "explanation" })], {
      anchor: true,
    });
    expect(explain?.kind).toBe("explain");
  });

  it("explains on the top rung once a figure anchors the turn", () => {
    const decisions = run([notKnowing, notKnowing, notKnowing, notKnowing], { anchor: true });
    expect(decisions[3]?.kind).toBe("explain");
    expect(decisions[2]?.kind).not.toBe("explain");
  });
});
