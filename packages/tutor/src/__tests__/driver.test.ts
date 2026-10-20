import { describe, expect, it } from "vitest";
import { createSessionDriver } from "../driver/session-driver.js";
import { assessmentOf, createHarness, interpretationOf, planOf, SESSION_ID, THREAD_ID } from "../testing/index.js";

describe("session driver", () => {
  it("plays a golden session turn by turn and returns the whole event stream", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }, { json: interpretationOf() }],
        plan_turn: [{ json: planOf() }, { json: planOf() }],
      },
    });
    const driver = createSessionDriver({ tutor: h.tutor, sessionId: SESSION_ID, threadId: THREAD_ID });
    const events = (await driver.runSession({ id: "g1", turns: [{ user: "hello" }, { user: "why?" }] })) as { event: string }[];
    expect(driver.name).toBe("tutor");
    expect(events.filter((e) => e.event === "turn.completed")).toHaveLength(2);
    expect(h.events.forSession(SESSION_ID)).toHaveLength(events.length);
  });
});

describe("async jobs", () => {
  it("assesses a justification off the critical path through the sink", async () => {
    const recorded: unknown[] = [];
    const h = createHarness({
      assessments: { record: (e) => void recorded.push(e) },
      scripts: {
        interpret_utterance: [{ json: interpretationOf({ intent: "justification" }) }],
        plan_turn: [{ json: planOf({ move: "reflect_back" }) }],
        assess_justification: [{ json: assessmentOf() }],
      },
    });
    const out = await h.turn("because each rectangle fits better");
    expect(out.result.status).toBe("done");
    await h.scheduler.idle();
    expect(h.tasks()).toContain("assess_justification");
    expect(recorded).toHaveLength(1);
  });
});
