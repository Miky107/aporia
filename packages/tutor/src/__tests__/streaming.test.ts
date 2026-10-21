import { describe, expect, it } from "vitest";
import {
  createHarness,
  explanationOf,
  interpretationOf,
  momentOf,
  planOf,
  type Harness,
  type TurnOutcome,
} from "../testing/index.js";

const deltas = (o: TurnOutcome): string[] =>
  o.events.filter((e) => e.event === "tutor.delta").map((e) => (e.data as { text: string }).text);
const names = (o: TurnOutcome): string[] => o.events.map((e) => e.event);
const planSaying = (say: string[], over: object = {}): { json: unknown } => ({
  json: { ...planOf(over), say },
});
const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const turn = (h: Harness, text = "What is an integral?"): Promise<TurnOutcome> => h.turn(text);

describe("streaming say", () => {
  it("speaks the first sentence before the reply has finished streaming", async () => {
    const reply = {
      ...planSaying(
        [
          "An integral adds up very small pieces of something.",
          "Imagine rectangles that cover the area under a curve.",
          "What do you think happens if I make them narrower?",
        ],
        { move: "elicit_prediction", strategyId: "predict_then_experiment" },
      ),
      gapMs: 600,
    };
    const h = createHarness({
      anchor: momentOf(),
      state: { activeMomentId: momentOf().id },
      scripts: { interpret_utterance: [{ json: interpretationOf() }], plan_turn: [reply] },
    });
    const out = await turn(h);
    const stamps = out.events
      .filter((e) => e.event === "tutor.delta")
      .map((e) => Date.parse(e.data.ts));
    expect(stamps.length).toBe(3);
    expect(stamps[0]).toBeLessThan(stamps[2] ?? 0);
    expect(out.result).toMatchObject({ status: "done", degraded: false });
    expect(h.tasks()).toEqual(["interpret_utterance", "plan_turn"]);
  });

  it("accepts the plain string form of say as well", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf() }],
      },
    });
    const out = await turn(h);
    expect(out.result.status).toBe("done");
    expect(deltas(out)).toEqual([
      "An integral adds up thin slices under a curve.",
      "Look at the figure calmly.",
      "What do you think will happen as the rectangles increase?",
    ]);
  });
});

describe("streaming say: splitting and cutoff", () => {
  it("splits a sentence over the word cap without dropping words", async () => {
    const long =
      "Think of each rectangle as a piece of a puzzle that settles under the curve, and watch how the pieces cover almost all of the space available between the axis and the line";
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [planSaying([long, "What do you see?"])],
      },
    });
    const spoken = deltas(await turn(h));
    for (const text of spoken) expect(words(text)).toBeLessThanOrEqual(18);
    expect(spoken.length).toBeGreaterThan(2);
    expect(spoken.join(" ").replace(/[.,]/g, "")).toContain("puzzle");
    expect(words(spoken.join(" "))).toBe(words(long) + words("What do you see?"));
  });

  it("drops verdict sentences and cuts everything after the first question", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [
          planSaying([
            "Correct, well done!",
            "Look at the figure.",
            "What do you think will happen?",
            "This is no longer said.",
          ]),
        ],
      },
    });
    expect(deltas(await turn(h))).toEqual([
      "Look at the figure.",
      "What do you think will happen?",
    ]);
  });
});

describe("streaming say: language", () => {
  it("drops Spanish verdict sentences for an explicit lang es harness", async () => {
    const h = createHarness({
      lang: "es",
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [
          planSaying([
            "¡Correcto, muy bien!",
            "Observa la figura.",
            "¿Qué crees que pasa?",
            "Esto ya no se dice.",
          ]),
        ],
      },
    });
    expect(deltas(await turn(h, "¿Qué es una integral?"))).toEqual([
      "Observa la figura.",
      "¿Qué crees que pasa?",
    ]);
  });

  it("speaks Spanish sentences unchanged when the harness is lang es", async () => {
    const h = createHarness({
      lang: "es",
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [
          planSaying([
            "Observa la figura con calma.",
            "¿Qué crees que pasará al aumentar los rectángulos?",
          ]),
        ],
      },
    });
    expect(deltas(await turn(h, "¿Qué es una integral?"))).toEqual([
      "Observa la figura con calma.",
      "¿Qué crees que pasará al aumentar los rectángulos?",
    ]);
  });
});

describe("streaming say: answer leaks", () => {
  it("checks every sentence for an answer leak and keeps what was already said", async () => {
    const h = createHarness({
      anchor: momentOf(),
      state: { pendingQuestion: true, hasResponse: false, activeMomentId: momentOf().id },
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [
          planSaying(
            [
              "Watch how the rectangles fill in.",
              "The sum rises as you increase n, from 2.5 to 2.6667.",
              "Do you see it?",
            ],
            { move: "elicit_prediction", strategyId: "predict_then_experiment" },
          ),
        ],
      },
    });
    const out = await turn(h);
    const spoken = deltas(out);
    expect(spoken[0]).toBe("Watch how the rectangles fill in.");
    expect(spoken.join(" ")).not.toContain("2.6667");
    expect(names(out)).toContain("guard.flagged");
    expect(out.result.status).toBe("fallback");
    expect(out.events.find((e) => e.event === "tutor.fallback")?.data).toMatchObject({
      reason: "guard",
    });
  });
});

const slowSentences = [
  "An integral accumulates small quantities.",
  "Think of adding up many very thin strips under a curve that rises.",
  "Each strip contributes a little to the total we are looking for.",
];
const slow = { ...planSaying(slowSentences), gapMs: 1000 };
const bridgeReply = {
  json: {
    ...planOf({ move: "reflect_back" }),
    say: ["So, which part of that idea seems hardest to you?"],
  },
};

describe("soft deadline after speech started", () => {
  it("finishes the sentence and asks the model for a Socratic transition", async () => {
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [slow, bridgeReply],
      },
    });
    const out = await turn(h);
    expect(out.result).toMatchObject({ status: "fallback", degraded: true });
    expect(h.tasks()).toEqual(["interpret_utterance", "plan_turn", "plan_turn"]);
    const order = names(out);
    expect(order.indexOf("tutor.delta")).toBeLessThan(order.indexOf("tutor.fallback"));
    expect(out.events.find((e) => e.event === "tutor.fallback")?.data).toMatchObject({
      strategy: "socratic_bridge",
    });
    expect(deltas(out).at(-1)).toBe("So, which part of that idea seems hardest to you?");
    expect(order.at(-1)).toBe("turn.completed");
    expect(JSON.stringify(h.provider.requests.at(-1))).toContain("[interrupted]");
  });

  it("ends on what was already said when the call budget is spent, adding no line of ours", async () => {
    const h = createHarness({
      limits: { maxModelCalls: 2 },
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [slow, bridgeReply],
      },
    });
    const out = await turn(h);
    expect(h.tasks()).toEqual(["interpret_utterance", "plan_turn"]);
    expect(out.result.status).toBe("fallback");
    const spoken = deltas(out);
    expect(spoken.length).toBeGreaterThanOrEqual(1);
    for (const text of spoken) expect(slowSentences).toContain(text);
    expect(names(out).at(-1)).toBe("turn.completed");
  });

  it("a bridge the model cannot write adds no line of ours", async () => {
    const h = createHarness({
      scripts: { interpret_utterance: [{ json: interpretationOf() }], plan_turn: [slow] },
    });
    const out = await turn(h);
    expect(h.tasks()).toContain("plan_turn");
    expect(out.result).toMatchObject({ status: "fallback", degraded: true });
    const spoken = deltas(out);
    expect(spoken.length).toBeGreaterThanOrEqual(1);
    for (const text of spoken) expect(slowSentences).toContain(text);
    expect(names(out).at(-1)).toBe("turn.completed");
  });
});

describe("explain.mechanism", () => {
  const explanation = {
    mechanism: [
      {
        focus: "riemann",
        say: "Each rectangle takes the height of the curve at its left edge.",
        set: { n: 4 },
      },
      { focus: "sum", say: "The reading adds up all those small areas." },
    ],
    say: ["So as n goes up, the sum approaches the real area."],
    reapply: { question: "And if the curve were x cubed?", set: { n: 8 } },
  };

  it("speaks mechanism, say and reapply, and leaves the tour as a patch on the figure", async () => {
    const h = createHarness({
      anchor: momentOf(),
      state: { pendingQuestion: false, hasResponse: true, stuckCounter: 4, ladderRung: 4 },
      scripts: {
        interpret_utterance: [{ json: interpretationOf({ intent: "request_hint" }) }],
        explain_mechanism: [{ json: explanation }],
      },
    });
    const out = await turn(h, "Explain it to me");
    expect(deltas(out)).toEqual([
      "Each rectangle takes the height of the curve at its left edge.",
      "The reading adds up all those small areas.",
      "So as n goes up, the sum approaches the real area.",
      "And if the curve were x cubed?",
    ]);
    const patch = out.events.find((e) => e.event === "moment.patch");
    expect(patch?.data).toMatchObject({
      momentId: momentOf().id,
      ops: [{ op: "add", path: "/tour" }],
    });
    const tour = (patch?.data as unknown as { ops: { value: { focus: string; say: string }[] }[] })
      .ops[0]?.value;
    expect(tour?.map((s) => s.focus)).toEqual(["riemann", "sum", "sum"]);
    expect(out.result).toMatchObject({ status: "done", degraded: false });
  });

  it("still works when the model sends say as one string", async () => {
    const h = createHarness({
      anchor: momentOf(),
      state: { pendingQuestion: false, hasResponse: true, stuckCounter: 4, ladderRung: 4 },
      scripts: {
        interpret_utterance: [{ json: interpretationOf({ intent: "request_hint" }) }],
        explain_mechanism: [{ json: explanationOf() }],
      },
    });
    const out = await turn(h, "Explain it to me");
    expect(deltas(out)).toEqual([
      "The sum grows because each rectangle fits the curve better.",
      "And with the function x cubed?",
    ]);
    expect(out.events.some((e) => e.event === "moment.patch")).toBe(true);
  });
});
