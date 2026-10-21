import type { SceneRequest, SceneSpec } from "@aporia/core/generated";
import type { Sweep } from "@aporia/scene-runtime";
import { describe, expect, it, vi } from "vitest";
import type { TurnRun } from "../loop/turn-run.js";
import { composeScene, type ComposeInput } from "../scene/compose.js";
import { bareProblem, thinProblem } from "../scene/thin.js";
import { verifyScene } from "../scene/verify.js";
import { functionSpec } from "../testing/index.js";

/** A sweep of a figure with one control, overridden field by field. */
const sweep = (over: Partial<Sweep> = {}): Sweep => ({
  texts: [],
  changing: [],
  dead: [],
  broken: [],
  controls: [],
  interactive: true,
  spreads: {},
  ...over,
});

const CEILING = "Show how a price ceiling creates a shortage between the supply and demand curves";
const RAMP =
  "Muestra como la fuerza de rozamiento cambia con la inclinacion de la rampa y el umbral de deslizamiento";

describe("thinProblem: the controls must move what the request names", () => {
  it("flags a figure whose moving parts name almost nothing the request is about", () => {
    const found = thinProblem(sweep({ changing: ["Price", "0.5", "2.60"] }), {
      intent: CEILING,
      lang: "en",
    });
    expect(found).toContain("changes only Price");
    expect(found).toContain("shortage");
    expect(found).toContain("demand");
    expect(found).not.toContain("Price,");
  });

  it("passes a figure whose moving parts carry the words of the request", () => {
    const moving = ["Quantity supplied", "Quantity demanded", "Shortage", "Price ceiling"];
    expect(
      thinProblem(sweep({ changing: moving }), { intent: CEILING, lang: "en" }),
    ).toBeUndefined();
  });

  it("counts the words of the control itself, and says so when only bare numbers move", () => {
    expect(
      thinProblem(sweep({ controls: ["Price ceiling", "Shortage", "Demand"] }), {
        intent: CEILING,
        lang: "en",
      }),
    ).toBeUndefined();
    const numbers = thinProblem(sweep({ changing: ["0", "2.44"] }), {
      intent: CEILING,
      lang: "en",
    });
    expect(numbers).toContain("only unnamed values");
  });

  it("works the same in Spanish, ignoring accents", () => {
    expect(thinProblem(sweep({ changing: ["Rampa"] }), { intent: RAMP, lang: "es" })).toContain(
      "rozamiento",
    );
    const named = ["Fuerza de rozamiento", "Umbral de deslizamiento", "Inclinación"];
    expect(
      thinProblem(sweep({ changing: named }), { intent: RAMP, lang: "es-MX" }),
    ).toBeUndefined();
  });
});

describe("thinProblem: a figure of many parts is not a bare decoration", () => {
  const joint = "Show how the knee joint moves and which ligaments tighten as it bends";

  it("passes controls that move five or more distinct named things, whatever the request calls them", () => {
    const parts = ["Hamstring", "Tibia", "Meniscus", "Patellar tendon", "Femur"];
    expect(thinProblem(sweep({ changing: parts }), { intent: joint, lang: "en" })).toBeUndefined();
  });

  it("counts a readout that counts up once, not once per value", () => {
    const counting = [
      "Total = 1.75",
      "Total = 2.24",
      "Total = 2.44",
      "Total = 2.50",
      "Total = 2.54",
    ];
    expect(thinProblem(sweep({ changing: counting }), { intent: CEILING, lang: "en" })).toContain(
      "changes only",
    );
  });

  it("does not take the words a request is phrased with for what it is about", () => {
    const intent =
      "area under x squared approximated by rectangles whose number the reader changes";
    const moving = sweep({
      changing: ["sum of rectangles = 1.75", "sum of rectangles = 2.24"],
      controls: ["Rectangles"],
    });
    expect(thinProblem(moving, { intent, lang: "en" })).toBeUndefined();
  });
});

describe("thinProblem: when it cannot tell, it says nothing", () => {
  const thin = sweep({ changing: ["Price"] });

  it("skips a figure that cannot be probed, has no control, or whose controls change nothing", () => {
    const asked = { intent: CEILING, lang: "en" };
    expect(thinProblem(undefined, asked)).toBeUndefined();
    expect(thinProblem(sweep({ interactive: false, changing: ["Price"] }), asked)).toBeUndefined();
    expect(thinProblem(sweep({ changing: [] }), asked)).toBeUndefined();
  });

  it("skips a request that is not in the language of the figure, or of no language it knows", () => {
    expect(thinProblem(thin, { intent: CEILING, lang: "es" })).toBeUndefined();
    expect(thinProblem(thin, { intent: CEILING, lang: "fr" })).toBeUndefined();
    expect(thinProblem(thin, { intent: CEILING })).toBeUndefined();
    expect(thinProblem(thin, { lang: "en" })).toBeUndefined();
    expect(
      thinProblem(thin, { intent: "Preis Angebot Nachfrage Knappheit Grenze", lang: "en" }),
    ).toBeUndefined();
  });

  it("skips a request that names too few things to compare", () => {
    expect(
      thinProblem(thin, { intent: "Plot the curve of the function", lang: "en" }),
    ).toBeUndefined();
  });
});

describe("verifyScene with the request", () => {
  const FIRST = { maxRung: "primitive" } as const;

  it("fails softly a sound figure whose controls move nothing the request names", () => {
    const checked = verifyScene(functionSpec(), { ...FIRST, intent: CEILING, lang: "en" });
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.soft).toBe(true);
    expect(checked.errors).toHaveLength(1);
    expect(checked.errors[0]).toMatch(/^display thin: /);
  });

  it("accepts the same figure when the request is about what its control moves", () => {
    const intent = "Rectangles approximating areas";
    expect(verifyScene(functionSpec(), { ...FIRST, intent, lang: "en" }).ok).toBe(true);
    expect(verifyScene(functionSpec(), FIRST).ok).toBe(true);
  });

  it("never reports a broken figure as soft", () => {
    const spec = functionSpec();
    const leaky = {
      ...spec,
      primitives: [
        ...spec.primitives,
        { type: "point", id: "p_1", on: "ax", at: { x: 1, y: 1 }, label: "p_1" },
      ],
    };
    const checked = verifyScene(leaky, { ...FIRST, intent: CEILING, lang: "en" });
    expect(checked.ok).toBe(false);
    if (!checked.ok) expect(checked.soft).toBe(false);
  });
});

describe("bareProblem: a figure of numbers and text draws nothing to look at", () => {
  const readout = { type: "label-readout", id: "r", label: "Rozamiento", value: "$f", unit: "N" };
  const spec = (...primitives: unknown[]): SceneSpec =>
    ({ ...functionSpec(), primitives }) as unknown as SceneSpec;

  it("flags a figure whose every primitive is a readout or a text frame", () => {
    expect(bareProblem(spec(readout))).toContain("nothing drawn");
    expect(bareProblem(spec(readout, { type: "text-frame", id: "t", text: "hi" }))).toContain(
      "draw the thing itself",
    );
  });

  it("passes a figure with any primitive that draws, and one with no primitive to judge", () => {
    expect(bareProblem(spec(readout, { type: "shape", id: "s" }))).toBeUndefined();
    expect(bareProblem(functionSpec())).toBeUndefined();
    expect(bareProblem(spec())).toBeUndefined();
  });
});

const SRC = {} as ComposeInput["src"];
const thinRequest: SceneRequest = { action: "new", kind: "function", intent: CEILING };

/** A run with only the fields composeScene reads; `repairs` is how many repair attempts it may make. */
function fakeRun(call: ReturnType<typeof vi.fn>, repairs: number): TurnRun {
  return {
    turnId: "turn-1",
    input: { sessionId: "s-1", threadId: "t-1", utterance: { lang: "en" } },
    abortKind: "none",
    call,
    deps: {
      newId: () => "moment-1",
      clock: { now: () => 0 },
      assembler: { assemble: () => ({}) },
      moments: { nextFigNumber: () => Promise.resolve(1) },
      limits: { maxRepairsPerTask: repairs },
    },
  } as unknown as TurnRun;
}

describe("composeScene with a thin figure", () => {
  const drafted = (): ReturnType<typeof vi.fn> =>
    vi.fn().mockResolvedValue({ ok: true, output: { spec: functionSpec(), title: "A figure" } });

  it("asks for a richer figure with the verifier's words, then shows the figure when no repair mends it", async () => {
    const call = drafted();
    const outcome = await composeScene(fakeRun(call, 1), { request: thinRequest, src: SRC });
    expect(call).toHaveBeenCalledTimes(2);
    const repair = call.mock.calls[1]?.[1] as { repairErrors: string[] };
    expect(repair.repairErrors[0]).toMatch(/^display thin: /);
    expect(outcome.kind).toBe("new");
    if (outcome.kind === "new") expect(outcome.degraded).toBe(false);
  });

  it("does not hold a figure back for it when the request names nothing to compare", async () => {
    const call = drafted();
    const plain: SceneRequest = { ...thinRequest, intent: "Plot the curve" };
    const outcome = await composeScene(fakeRun(call, 1), { request: plain, src: SRC });
    expect(call).toHaveBeenCalledTimes(1);
    expect(outcome.kind).toBe("new");
  });
});
