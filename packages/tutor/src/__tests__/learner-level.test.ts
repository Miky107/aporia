import { describe, expect, it } from "vitest";
import { createHarness, interpretationOf, planOf, THREAD_ID } from "../testing/index.js";

describe("learner level from the reading", () => {
  it("keeps the level a reading shows on the thread", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf({ learnerLevel: "novice" }) }],
        plan_turn: [{ json: planOf() }],
      },
    });
    await h.turn("I have never written a compiler, what is a pass?");
    const thread = await h.context.load(THREAD_ID);
    expect(thread.learner.level).toBe("novice");
  });

  it("keeps the level already held when a later reading shows none", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [
          { json: interpretationOf({ learnerLevel: "expert" }) },
          { json: interpretationOf({ learnerLevel: "unknown" }) },
        ],
        plan_turn: [{ json: planOf() }, { json: planOf() }],
      },
    });
    await h.turn("I write lowering passes for a living.");
    await h.turn("And what does that change?");
    const thread = await h.context.load(THREAD_ID);
    expect(thread.learner.level).toBe("expert");
  });

  it("gives the planner the level on the turns after it is read", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [
          { json: interpretationOf({ learnerLevel: "novice" }) },
          { json: interpretationOf() },
        ],
        plan_turn: [{ json: planOf() }, { json: planOf() }],
      },
    });
    await h.turn("I have never written a compiler.");
    await h.turn("So what?");
    expect(h.provider.requests.some((r) => JSON.stringify(r).includes("novice · "))).toBe(true);
  });
});
