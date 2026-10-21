import { describe, expect, it } from "vitest";
import type { StanceReading } from "../stance/stance.js";
import { createHarness, draftOf, interpretationOf, newScene, planOf } from "../testing/index.js";

const THREAD = "22222222-2222-4222-8222-222222222222";
const scripted = (stances: readonly (StanceReading | undefined)[]) =>
  createHarness({
    scripts: {
      interpret_utterance: stances.map((stance) => ({
        json: interpretationOf(stance ? { stance } : {}),
      })),
      plan_turn: stances.map(() => ({ json: planOf({ scene: newScene() }) })),
      compose_scene: stances.map(() => ({ json: draftOf() })),
    },
  });

describe("turn loop: stance", () => {
  it("announces the first reading before any speech and turns in that stance", async () => {
    const h = scripted([{ mode: "debug", confidence: 0.9 }]);
    const out = await h.turn("our cache serves stale prices since the deploy");
    const order = out.events.map((e) => e.event);
    const changed = out.events.find((e) => e.event === "thread.mode_changed");
    expect(changed?.data).toMatchObject({ mode: "debug", source: "inferred", confidence: 0.9 });
    expect(changed?.data).not.toHaveProperty("previous");
    expect(order.indexOf("interpretation.made")).toBeLessThan(order.indexOf("thread.mode_changed"));
    expect(order.indexOf("thread.mode_changed")).toBeLessThan(order.indexOf("tutor.delta"));
    const state = await h.context.load(THREAD);
    expect(state.mode).toBe("debug");
    expect(state.engine?.stance).toMatchObject({ mode: "debug", source: "inferred" });
  });

  it("stays put on one middling reading and says nothing", async () => {
    const h = scripted([
      { mode: "learn", confidence: 0.8 },
      { mode: "studio", confidence: 0.8 },
    ]);
    await h.turn("how do scenes build suspense?");
    const second = await h.turn("here is my scene");
    expect(second.events.some((e) => e.event === "thread.mode_changed")).toBe(false);
    expect((await h.context.load(THREAD)).engine?.stance).toMatchObject({
      mode: "learn",
      candidate: "studio",
      streak: 1,
    });
  });
});
