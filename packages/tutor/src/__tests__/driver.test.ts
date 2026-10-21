import { describe, expect, it } from "vitest";
import { createSessionDriver } from "../driver/session-driver.js";
import {
  assessmentOf,
  createHarness,
  draftOf,
  interpretationOf,
  momentOf,
  planOf,
  SESSION_ID,
  THREAD_ID,
} from "../testing/index.js";

describe("session driver", () => {
  it("plays a golden session turn by turn and returns the whole event stream", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }, { json: interpretationOf() }],
        plan_turn: [{ json: planOf() }, { json: planOf() }],
        compose_scene: [{ json: draftOf() }, { json: draftOf() }],
      },
    });
    const driver = createSessionDriver({
      tutor: h.tutor,
      sessionId: SESSION_ID,
      threadId: THREAD_ID,
    });
    const events = (await driver.runSession({
      id: "g1",
      turns: [{ user: "hello" }, { user: "why?" }],
    })) as { event: string }[];
    expect(driver.name).toBe("tutor");
    expect(events.filter((e) => e.event === "turn.completed")).toHaveLength(2);
    expect(h.events.forSession(SESSION_ID)).toHaveLength(events.length);
  });
});

const OBJECTIVE = "Explain why the rectangles approach the area under the curve";

describe("async jobs", () => {
  const justified = (over: { state?: object; recorded?: unknown[] }) =>
    createHarness({
      assessments: { record: (e) => void over.recorded?.push(e) },
      anchor: momentOf(),
      state: { activeMomentId: momentOf().id, ...over.state },
      scripts: {
        interpret_utterance: [{ json: interpretationOf({ intent: "justification" }) }],
        plan_turn: [{ json: planOf({ move: "reflect_back" }) }],
        assess_justification: [{ json: assessmentOf() }],
      },
    });

  it("assesses a justification off the critical path through the sink", async () => {
    const recorded: unknown[] = [];
    const h = justified({ recorded, state: { objective: OBJECTIVE } });
    const out = await h.turn("because each rectangle fits better");
    expect(out.result.status).toBe("done");
    await h.scheduler.idle();
    expect(h.tasks()).toContain("assess_justification");
    expect(recorded).toHaveLength(1);
  });

  it("takes the assessment criteria from the thread objective", async () => {
    const h = justified({ state: { objective: OBJECTIVE } });
    await h.turn("because each rectangle fits better");
    await h.scheduler.idle();
    expect(h.tasks().at(-1)).toBe("assess_justification");
    expect(JSON.stringify(h.provider.requests.at(-1))).toContain(OBJECTIVE);
  });

  it("runs no assessment at all when the thread has no objective", async () => {
    const recorded: unknown[] = [];
    const h = justified({ recorded });
    const out = await h.turn("because each rectangle fits better");
    expect(out.result.status).toBe("done");
    await h.scheduler.idle();
    expect(h.tasks()).not.toContain("assess_justification");
    expect(recorded).toHaveLength(0);
  });
});
