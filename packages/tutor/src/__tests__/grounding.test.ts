import type { TurnPlan } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import {
  createHarness,
  draftOf,
  interpretationOf,
  newScene,
  planOf,
  type Harness,
  type TurnOutcome,
} from "../testing/index.js";

const deltas = (o: TurnOutcome): string[] =>
  o.events.filter((e) => e.event === "tutor.delta").map((e) => (e.data as { text: string }).text);

const EXPLAIN = "Un circuito es un camino cerrado por donde pasa la corriente.";

/**
 * A plan in stream order (move, strategyId, representation, fit, scene, asks, rationale, say), as the planner emits it.
 * The scripted provider streams fields in object key order, so `say` has to come last for `asks` and `scene` to arrive
 * before the sentences that depend on them.
 */
const planWith = (say: string[], over: Partial<TurnPlan> = {}): { json: unknown } => {
  const {
    move,
    strategyId,
    representation,
    fit,
    scene,
    asks = [],
    rationale,
  } = {
    ...planOf(),
    ...over,
  };
  return {
    json: { move, strategyId, representation, fit, scene, asks, rationale, say },
  };
};

const harnessFor = (
  plan: { json: unknown },
  lang = "en",
  compose: { json: unknown }[] = [{ json: draftOf() }],
): Harness =>
  createHarness({
    lang,
    scripts: {
      interpret_utterance: [{ json: interpretationOf() }],
      plan_turn: [plan],
      compose_scene: compose,
    },
  });

describe("grounding of the closing question (plan.turn asks)", () => {
  it("drops a question built on a concept the explanation never introduced", async () => {
    const plan = planWith([EXPLAIN, "¿Qué guarda el bloque?"], { asks: ["bloque"] });
    const h = harnessFor(plan, "es");
    expect(deltas(await h.turn("¿Cómo funcionan los circuitos dentro del celular?"))).toEqual([
      EXPLAIN,
    ]);
  });

  it("keeps a question about a concept the explanation introduced", async () => {
    const say = [
      "Un transistor es un interruptor que controla la corriente.",
      "¿Qué pasa si el transistor deja de conducir?",
    ];
    const h = harnessFor(planWith(say, { asks: ["transistor"] }), "es");
    expect(deltas(await h.turn("¿Cómo funcionan los circuitos?"))).toEqual(say);
  });

  it("keeps a question about a word the person used", async () => {
    const say = [EXPLAIN, "¿Qué hace la batería del celular cuando se descarga?"];
    const h = harnessFor(planWith(say, { asks: ["celular"] }), "es");
    expect(deltas(await h.turn("¿Cómo funcionan los circuitos dentro del celular?"))).toEqual(say);
  });

  it("keeps a plan that declares no asks, since nothing needs grounding", async () => {
    const say = [EXPLAIN, "What do you think happens when the loop breaks?"];
    const h = harnessFor(planWith(say, { asks: [] }));
    expect(deltas(await h.turn("How do circuits work?"))).toEqual(say);
  });

  it("drops a statement that points at a planned figure when the figure never arrives", async () => {
    const say = ["Piensa en el área primero.", "Observa la figura con calma."];
    const plan = planWith(say, { scene: newScene(), asks: [] });
    const h = harnessFor(plan, "es", [{ json: {} }]);
    expect(deltas(await h.turn("¿Qué es una integral?"))).toEqual(["Piensa en el área primero."]);
  });

  it("keeps the same statement when the planned figure is created", async () => {
    const say = ["Piensa en el área primero.", "Observa la figura con calma."];
    const plan = planWith(say, { scene: newScene(), asks: [] });
    const h = harnessFor(plan, "es");
    expect(deltas(await h.turn("¿Qué es una integral?"))).toEqual(say);
  });
});
