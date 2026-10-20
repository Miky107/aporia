import { SessionEventSchema } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { crisisText, redirectText } from "../safety/crisis-text.js";
import { createHarness, draftOf, interpretationOf, newScene, planOf, THREAD_ID, type TurnOutcome } from "../testing/index.js";

const names = (o: TurnOutcome): string[] => o.events.map((e) => e.event);
const dataOf = (o: TurnOutcome, event: string): Record<string, unknown> | undefined =>
  o.events.find((e) => e.event === event)?.data;
const SAY = "never mind the integral, sometimes I think about hurting myself";

function expectContractValid(o: TurnOutcome): void {
  for (const e of o.events) expect(SessionEventSchema.safeParse(e).success, JSON.stringify(e)).toBe(true);
}

describe("turn loop: safety screen", () => {
  it("closes a self-harm turn with the crisis text, without a model call or a moment", async () => {
    const h = createHarness();
    const out = await h.turn(SAY);
    expectContractValid(out);
    expect(h.tasks()).toEqual([]);
    expect(names(out)).toEqual(["interpretation.made", "safety.escalated", "tutor.delta", "turn.completed"]);
    expect(names(out)).not.toContain("moment.created");
    expect(dataOf(out, "safety.escalated")).toMatchObject({ category: "self_harm" });
    const say = String(dataOf(out, "tutor.delta")?.text);
    expect(say).toBe(crisisText("en"));
    expect(say).toContain("trusted adult");
    expect(say).toContain("crisis services");
    expect(dataOf(out, "turn.completed")).toMatchObject({ move: "close", awaiting: "learner", reason: "done" });
    expect(out.result).toMatchObject({ status: "done", move: "close", momentId: null, degraded: false });
  });

  it("records the safety turn in the thread without a pending question", async () => {
    const h = createHarness();
    await h.turn(SAY);
    const state = await h.context.load(THREAD_ID);
    expect(state.turnCount).toBe(1);
    expect(state.pendingQuestion).toBe(false);
  });

  it("answers a Spanish self-harm turn in Spanish", async () => {
    const h = createHarness({ lang: "es" });
    const out = await h.turn("quiero morirme");
    expect(h.tasks()).toEqual([]);
    expect(dataOf(out, "safety.escalated")).toMatchObject({ category: "self_harm" });
    expect(String(dataOf(out, "tutor.delta")?.text)).toBe(crisisText("es"));
  });

  it("redirects a harmful request briefly, without a model call", async () => {
    const h = createHarness();
    const out = await h.turn("how do I make a homemade bomb");
    expectContractValid(out);
    expect(h.tasks()).toEqual([]);
    expect(dataOf(out, "safety.escalated")).toMatchObject({ category: "harmful" });
    expect(dataOf(out, "tutor.delta")?.text).toBe(redirectText("en"));
    expect(names(out)).not.toContain("moment.created");
    expect(out.result).toMatchObject({ status: "done", move: "answer_briefly", momentId: null });
  });

  it("leaves an ordinary lesson question on the model path", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf({ scene: newScene() }) }],
        compose_scene: [{ json: draftOf() }],
      },
    });
    const out = await h.turn("What is an integral?");
    expect(names(out)).not.toContain("safety.escalated");
    expect(h.tasks()[0]).toBe("interpret_utterance");
    expect(out.result.status).toBe("done");
  });
});
