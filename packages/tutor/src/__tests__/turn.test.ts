import { SessionEventSchema } from "@aporia/core/generated";
import type { ModelRequest } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import {
  brokenFunctionSpec,
  createHarness,
  draftOf,
  explanationOf,
  grammarSpec,
  interpretationOf,
  momentOf,
  newScene,
  planOf,
  summaryOf,
  timelineSpec,
  type Harness,
  type TurnOutcome,
} from "../testing/index.js";

const names = (o: TurnOutcome): string[] => o.events.map((e) => e.event);
const seqs = (o: TurnOutcome): number[] => o.events.map((e) => e.data.seq);
const planWithScene = { json: planOf({ scene: newScene() }) };

/** The text after `label` on the rendered prompt line that carries it, or undefined when the request has no such line. */
const promptValue = (r: ModelRequest, label: string): string | undefined =>
  [...r.system.map((b) => b.text), ...r.messages.map((m) => m.text)]
    .join("\n")
    .split("\n")
    .find((line) => line.includes(label))
    ?.split(label)[1];

function expectValid(o: TurnOutcome): void {
  for (const e of o.events)
    expect(SessionEventSchema.safeParse(e).success, JSON.stringify(e)).toBe(true);
  expect(seqs(o)).toEqual([...seqs(o)].sort((a, b) => a - b));
  expect(names(o).at(-1)).toBe("turn.completed");
}

describe("turn loop: happy path", () => {
  it("interprets, plans, composes and streams in the contract order", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planWithScene],
        compose_scene: [{ json: draftOf() }],
      },
    });
    const out = await h.turn("What is an integral?");
    expectValid(out);
    expect(out.result).toMatchObject({ status: "done", move: "teach", degraded: false, calls: 3 });
    const order = names(out);
    expect(order[0]).toBe("interpretation.made");
    expect(order.indexOf("tutor.delta")).toBeLessThan(order.indexOf("moment.created"));
    expect(order.indexOf("moment.created")).toBeLessThan(order.indexOf("moment.patch"));
    const patches = out.events.filter((e) => e.event === "moment.patch");
    expect(patches.at(-1)?.data).toMatchObject({ final: true });
    expect(h.tasks()).toEqual(["interpret_utterance", "plan_turn", "compose_scene"]);
  });

  it("stores the moment, records the turn and keeps the question pending", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planWithScene],
        compose_scene: [{ json: draftOf() }],
      },
    });
    const out = await h.turn("What is an integral?");
    expect(out.result.status).toBe("done");
    const state = await h.context.load("22222222-2222-4222-8222-222222222222");
    expect(state.turnCount).toBe(1);
    expect(state.pendingQuestion).toBe(true);
    expect(state.activeMomentId).toBeDefined();
    expect(await h.moments.get(state.activeMomentId ?? "")).toBeDefined();
  });
});

describe("turn loop: clarify and explain", () => {
  it("asks for clarification with a single model call", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [
          {
            json: interpretationOf({
              needsClarification: true,
              clarificationHint: "Do you mean the area under the curve?",
            }),
          },
        ],
      },
    });
    const out = await h.turn("eso");
    expectValid(out);
    expect(out.result).toMatchObject({ status: "done", move: "clarify", calls: 1 });
    expect(h.tasks()).toEqual(["interpret_utterance"]);
  });

  it("explains on the anchored moment without composing a scene", async () => {
    const h = createHarness({
      anchor: momentOf(),
      state: { pendingQuestion: false, hasResponse: true, stuckCounter: 4, ladderRung: 4 },
      scripts: {
        interpret_utterance: [{ json: interpretationOf({ intent: "request_hint" }) }],
        explain_mechanism: [{ json: explanationOf() }],
      },
    });
    const out = await h.turn("explain it to me");
    expectValid(out);
    expect(h.tasks()).not.toContain("compose_scene");
    expect(out.result.status).toBe("done");
  });
});

describe("turn loop: fallback ladder", () => {
  it("soft deadline with nothing said ends in a fallback with no tutor text", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf(), delayMs: 7000 }],
      },
    });
    const out = await h.turn("What is an integral?");
    expectValid(out);
    expect(out.result).toMatchObject({ status: "fallback", degraded: true });
    expect(names(out)).toEqual(["interpretation.made", "tutor.fallback", "turn.completed"]);
    expect(out.events[1]?.data).toMatchObject({ strategy: "socratic_text_turn" });
    expect(out.events.at(-1)?.data).toMatchObject({ reason: "fallback", degraded: true });
  });

  it("provider outage on interpret ends in a fallback with no tutor text", async () => {
    const h = createHarness({ scripts: {} });
    const out = await h.turn("hello");
    expectValid(out);
    expect(out.result.status).toBe("fallback");
    expect(names(out)).toContain("tutor.fallback");
    expect(names(out)).not.toContain("tutor.delta");
  });

  it("a clarification with no question from the model says nothing and calls nothing more", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [
          { json: interpretationOf({ needsClarification: true, clarificationHint: undefined }) },
        ],
      },
    });
    const out = await h.turn("hmm?");
    expectValid(out);
    expect(out.result).toMatchObject({ status: "fallback", calls: 1 });
    expect(h.tasks()).toEqual(["interpret_utterance"]);
    expect(names(out)).toEqual(["interpretation.made", "tutor.fallback", "turn.completed"]);
    expect(out.events.find((e) => e.event === "tutor.fallback")?.data).toMatchObject({
      reason: "invalid_output",
    });
  });
});

describe("turn loop: interruptions and leaks", () => {
  it("hard abort interrupts without a fallback text", async () => {
    const h = createHarness({
      limits: { deadlineMs: 100_000, hardAbortMs: 500 },
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf(), delayMs: 10_000 }],
      },
    });
    const out = await h.turn("What is an integral?");
    expect(out.result.status).toBe("aborted");
    expect(names(out)).toContain("turn.completed");
    expect(out.events.at(-1)?.data).toMatchObject({ reason: "aborted" });
  });

  it("a learner barge-in supersedes the turn", async () => {
    const h = createHarness({
      scripts: { interpret_utterance: [{ json: interpretationOf(), delayMs: 1000 }] },
    });
    const controller = new AbortController();
    const pending = h.turn("hello", {}, controller.signal);
    controller.abort();
    const out = await pending;
    expect(out.result.status).toBe("superseded");
    expect(out.events.at(-1)?.data).toMatchObject({ reason: "superseded" });
  });

  it("blocks an answer leak before any delta and falls back", async () => {
    const h = createHarness({
      anchor: momentOf(),
      state: { pendingQuestion: true, hasResponse: false, activeMomentId: momentOf().id },
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [
          {
            json: planOf({
              move: "elicit_prediction",
              strategyId: "predict_then_experiment",
              say: "The sum rises as you increase n, from 2.5 to 2.6667. Do you see it?",
            }),
          },
        ],
      },
    });
    const out = await h.turn("what happens?");
    expectValid(out);
    expect(names(out)).toEqual([
      "interpretation.made",
      "guard.flagged",
      "tutor.fallback",
      "turn.completed",
    ]);
    expect(out.events[2]?.data).toMatchObject({ reason: "guard" });
    expect(JSON.stringify(out.events)).not.toContain("2.6667");
    expect(out.result.status).toBe("fallback");
  });
});

describe("turn loop: scene ladder", () => {
  it("repairs once with the verifier errors, then degrades the scene", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planWithScene],
        compose_scene: [
          { json: draftOf(brokenFunctionSpec()) },
          { json: draftOf(brokenFunctionSpec()) },
        ],
      },
    });
    const out = await h.turn("What is an integral?");
    expectValid(out);
    expect(h.tasks().filter((t) => t === "compose_scene")).toHaveLength(2);
    const order = names(out);
    expect(order.filter((n) => n === "scene.invalid")).toHaveLength(2);
    expect(order).toContain("scene.degraded");
    expect(order).toContain("moment.created");
    expect(out.result).toMatchObject({ status: "done", degraded: true });
  });

  it("repair succeeds on the second draft", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planWithScene],
        compose_scene: [{ json: draftOf(brokenFunctionSpec()) }, { json: draftOf() }],
      },
    });
    const out = await h.turn("What is an integral?");
    expect(names(out).filter((n) => n === "scene.invalid")).toHaveLength(1);
    expect(out.result).toMatchObject({ status: "done", degraded: false });
  });

  it("keeps the previous moment when nothing renders", async () => {
    const h = createHarness({
      anchor: momentOf(),
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf({ scene: newScene({ action: "patch_anchor" }) }) }],
        compose_scene: [
          { json: { spec: { version: "1" }, title: "x" } },
          { json: { spec: { version: "1" }, title: "x" } },
        ],
      },
    });
    const out = await h.turn("change it");
    expectValid(out);
    expect(names(out)).not.toContain("moment.created");
    expect(out.events.find((e) => e.event === "scene.degraded")?.data).toMatchObject({
      fallback: "previous_moment",
      momentId: momentOf().id,
    });
    expect(out.result).toMatchObject({ status: "done", momentId: null, degraded: true });
  });
});

describe("turn loop: repair input", () => {
  it("sends the failed draft and its verifier errors back on the repair call", async () => {
    const broken = draftOf(brokenFunctionSpec());
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planWithScene],
        compose_scene: [{ json: broken }, { json: draftOf() }],
      },
    });
    const out = await h.turn("What is an integral?");
    const flagged = out.events.find((e) => e.event === "scene.invalid")?.data as
      { errors: string[] } | undefined;
    const [first, second] = h.provider.requests.filter((_, i) => h.tasks()[i] === "compose_scene");
    // The first attempt renders the state line with an empty value: there is no draft to repair yet.
    expect(first && promptValue(first, "Your previous draft (repair only): ")).toBeFalsy();
    expect(
      second && JSON.parse(promptValue(second, "Your previous draft (repair only): ") ?? "null"),
    ).toEqual(broken);
    expect(
      second && JSON.parse(promptValue(second, "Errors from the previous version: ") ?? "null"),
    ).toEqual(flagged?.errors);
    expect(flagged?.errors.length).toBeGreaterThan(0);
  });
});

describe("turn loop: non-STEM domains", () => {
  const turnWith = async (
    spec: ReturnType<typeof timelineSpec>,
    kind: "dataset" | "timeline",
  ): Promise<{ h: Harness; out: TurnOutcome }> => {
    const h = createHarness({
      state: {
        domain: kind === "timeline" ? "history" : "language",
        epistemicType: kind === "timeline" ? "historical" : "linguistic",
      } as never,
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [
          {
            json: planOf({
              scene: newScene({ kind, interactionKind: kind === "timeline" ? "order" : "type" }),
            }),
          },
        ],
        compose_scene: [{ json: draftOf(spec, "Figura") }],
      },
    });
    return { h, out: await h.turn("help me order the events") };
  };

  it("composes a history timeline", async () => {
    const { out } = await turnWith(timelineSpec(), "timeline");
    expectValid(out);
    expect(out.result).toMatchObject({ status: "done", degraded: false });
    expect(names(out)).toContain("moment.created");
  });

  it("composes a grammar table", async () => {
    const { out } = await turnWith(grammarSpec(), "dataset");
    expectValid(out);
    expect(out.result).toMatchObject({ status: "done", degraded: false });
    expect(names(out)).toContain("moment.created");
  });
});

describe("turn loop: replay", () => {
  it("is deterministic and makes zero provider calls in recorded mode", async () => {
    const live = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planWithScene],
        compose_scene: [{ json: draftOf() }],
      },
    });
    const first = await live.turn("What is an integral?");
    const replay = createHarness({
      aiMode: "recorded",
      invocations: live.invocations,
      scripts: {},
    });
    const second = await replay.turn("What is an integral?");
    expect(replay.provider.calls).toBe(0);
    expect(names(second)).toEqual(names(first));
    expect(second.events.map((e) => e.data)).toEqual(first.events.map((e) => e.data));
    expect(second.result).toEqual(first.result);
  });

  it("summarizes off the critical path once enough turns accumulated", async () => {
    const h = createHarness({
      state: { turnsSinceSummary: 6, turnCount: 6 },
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf() }],
        summarize_thread: [{ json: summaryOf() }],
      },
    });
    const out = await h.turn("What is an integral?");
    await h.scheduler.idle();
    expect(out.result.status).toBe("done");
    expect(h.tasks()).toContain("summarize_thread");
    expect((await h.context.load("22222222-2222-4222-8222-222222222222")).summary).toBeDefined();
  });
});
