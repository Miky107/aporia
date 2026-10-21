import type { SceneSpec } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { salvageSpec } from "../scene/salvage.js";
import { degradeSpec, verifyScene } from "../scene/verify.js";
import {
  brokenFunctionSpec,
  createHarness,
  draftOf,
  functionSpec,
  interpretationOf,
  newScene,
  planOf,
} from "../testing/index.js";

const FIRST = { maxRung: "primitive" } as const;
const TABLE = { maxRung: "table" } as const;
const passing = { at: { x: 1 }, expect: { y: 1 }, tol: 1e-9 };
const failing = { at: { x: 1 }, expect: { y: 5 }, tol: 1e-9 };

/** The verified figure with its model checks replaced. */
const withChecks = (checks: NonNullable<SceneSpec["model"]["checks"]>): SceneSpec => {
  const spec = functionSpec();
  return { ...spec, model: { ...spec.model, checks } };
};

const CITATIONS: NonNullable<SceneSpec["citations"]> = [
  { id: "c1", quote: "Riemann sums approximate areas", sourceDocumentId: "doc-1", spanId: "s1" },
  { id: "c2", quote: "Left endpoints underestimate", sourceDocumentId: "doc-1", spanId: "s2" },
];

const CLAIMS: NonNullable<SceneSpec["claims"]> = [
  {
    id: "k1",
    kind: "quote",
    text: "Riemann sums approximate areas",
    grounding: { mode: "cited", citations: ["c1"] },
  },
  {
    id: "k2",
    kind: "computation",
    text: "The left sum equals the value shown",
    grounding: { mode: "computed", expr: "riemann_left(n)" },
    targets: ["sum.value"],
  },
];

const grounded = (): SceneSpec => ({ ...functionSpec(), citations: CITATIONS, claims: CLAIMS });

describe("verifyScene reports every failure with its path", () => {
  it("runs the model checks when composition rules already fail", () => {
    const broken = brokenFunctionSpec();
    const checked = verifyScene(
      { ...broken, model: { ...broken.model, checks: [failing] } },
      FIRST,
    );
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.paths).toContain("model.checks[0]");
    expect(checked.paths.some((p) => p.startsWith("primitives[4]"))).toBe(true);
    expect(checked.errors.some((e) => e.startsWith("check model.checks[0]"))).toBe(true);
  });

  it("tags a failing check with its index in model.checks", () => {
    const checked = verifyScene(withChecks([passing, failing]), FIRST);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.paths).toEqual(["model.checks[1]"]);
    expect(checked.errors).toHaveLength(1);
  });

  it("fails a model that has no check left to verify it", () => {
    const checked = verifyScene(withChecks([]), FIRST);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.paths).toContain("model.checks");
  });
});

describe("verifyScene holds a figure to the display gate", () => {
  it("rejects a figure that verifies but would show a raw id to the learner", () => {
    const spec = functionSpec();
    const leaky: SceneSpec = {
      ...spec,
      primitives: [
        ...spec.primitives,
        { type: "point", id: "p_1", on: "ax", at: { x: 1, y: 1 }, label: "p_1" },
      ],
    };
    const checked = verifyScene(leaky, TABLE);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.errors.some((e) => e.startsWith("display "))).toBe(true);
  });

  it("points at a primitive the runtime would replace, and says why it failed", () => {
    const spec = functionSpec();
    const broken: SceneSpec = {
      ...spec,
      primitives: spec.primitives.map((p) => (p.id === "riemann" ? { ...p, n: "!$n" } : p)),
    };
    const checked = verifyScene(broken, TABLE);
    expect(checked.ok).toBe(false);
    if (checked.ok) return;
    expect(checked.paths).toEqual(["primitives[2]"]);
    expect(checked.errors.join(" ")).toContain(
      "riemann: area -> curve: area.n must be a finite number",
    );
  });

  it("accepts the figure the gate passes", () => {
    expect(verifyScene(functionSpec(), FIRST).ok).toBe(true);
  });
});

describe("degradeSpec drops only what the verifier points at", () => {
  it("drops a failing check and keeps the verified model", () => {
    const degraded = degradeSpec(withChecks([passing, failing]), ["model.checks[1]"]);
    expect(degraded?.model.checks).toEqual([passing]);
    expect(degraded?.primitives).toHaveLength(functionSpec().primitives.length);
    expect(degraded && verifyScene(degraded, TABLE).ok).toBe(true);
  });

  it("gives up when the path names no entry that exists", () => {
    expect(degradeSpec(functionSpec(), ["primitives[9]"])).toBeUndefined();
  });

  it("gives up when every check fails", () => {
    expect(degradeSpec(withChecks([failing]), ["model.checks[0]"])).toBeUndefined();
  });

  it("keeps claims and citations unless a path points into them", () => {
    const degraded = degradeSpec(grounded(), ["primitives[2]"]);
    expect(degraded?.citations).toHaveLength(2);
    expect(degraded?.claims).toHaveLength(2);
  });

  it("drops a citation and the claims that cite it", () => {
    const degraded = degradeSpec(grounded(), ["citations[0]"]);
    expect(degraded?.citations?.map((c) => c.id)).toEqual(["c2"]);
    expect(degraded?.claims?.map((k) => k.id)).toEqual(["k2"]);
  });

  it("drops the claim a path points at and keeps its citations", () => {
    const degraded = degradeSpec(grounded(), ["claims[0]"]);
    expect(degraded?.claims?.map((k) => k.id)).toEqual(["k2"]);
    expect(degraded?.citations).toHaveLength(2);
  });
});

describe("degradeSpec prunes every reference left dangling", () => {
  it("prunes bindings, tour steps and the probe that point at a dropped primitive", () => {
    const spec: SceneSpec = {
      ...functionSpec(),
      tour: [
        { focus: "sum", say: "Read it" },
        { focus: "riemann", say: "Look" },
      ],
    };
    const degraded = degradeSpec(spec, ["primitives[3]"]);
    expect(degraded?.bindings).toEqual([{ param: "n", to: ["riemann.n"] }]);
    expect(degraded?.tour?.map((s) => s.focus)).toEqual(["riemann"]);
    expect(degraded?.question?.probe).toBeUndefined();
  });

  it("cascades a dropped axes to the curve and area hosted on it", () => {
    const degraded = degradeSpec(functionSpec(), ["primitives[0]"]);
    expect(degraded?.primitives.map((p) => p.id)).toEqual(["sum"]);
    expect(degraded?.bindings).toEqual([{ param: "n", to: ["sum.value"] }]);
    expect(degraded?.question?.probe).toBeDefined();
  });

  it("drops an interaction whose captured primitive is gone", () => {
    const spec: SceneSpec = {
      ...functionSpec(),
      interaction: [{ id: "drag-top", kind: "drag", label: "Move the top", capture: "riemann" }],
    };
    expect(degradeSpec(spec, ["primitives[2]"])?.interaction).toEqual([]);
  });

  it("prunes layout regions and constraints that name a dropped primitive", () => {
    const spec: SceneSpec = {
      ...functionSpec(),
      layout: {
        regions: [
          { id: "main", primitives: ["ax", "f"] },
          { id: "side", primitives: ["sum"] },
        ],
        constraints: [{ a: "f", b: "sum", rel: "below" }],
      },
    };
    const degraded = degradeSpec(spec, ["primitives[0]"]);
    expect(degraded?.layout?.regions?.map((r) => r.id)).toEqual(["side"]);
    expect(degraded?.layout?.constraints).toEqual([]);
  });
});

describe("salvageSpec strips and renames but never invents", () => {
  it("leaves a figure that already verifies unchanged", () => {
    expect(salvageSpec(functionSpec())).toEqual(functionSpec());
  });

  it("flattens props, keeping a top-level key over the same key in props", () => {
    const base = functionSpec();
    const nested: SceneSpec = {
      ...base,
      primitives: [
        {
          type: "axes",
          id: "ax",
          props: { x: { range: [0, 9], label: "nested" }, y: { range: [0, 4], label: "f(x)" } },
          x: { range: [0, 2], label: "x" },
        },
        ...base.primitives.slice(1),
      ],
    };
    expect(salvageSpec(nested).primitives[0]).toEqual({
      type: "axes",
      id: "ax",
      x: { range: [0, 2], label: "x" },
      y: { range: [0, 4], label: "f(x)" },
    });
  });
});

describe("salvageSpec drops what the scene cannot hold", () => {
  it("drops keys the catalog does not declare for the primitive's type", () => {
    const base = functionSpec();
    const stray: SceneSpec = {
      ...base,
      primitives: base.primitives.map((p, i) => (i === 0 ? { ...p, bogus: true } : p)),
    };
    expect(salvageSpec(stray)).toEqual(base);
  });

  it("drops top-level keys the scene schema does not declare", () => {
    const extra = { ...functionSpec(), extra: 1 };
    expect(salvageSpec(extra)).toEqual(functionSpec());
  });

  it("leaves a primitive of a type outside the catalog as it is", () => {
    const broken = brokenFunctionSpec();
    expect(salvageSpec(broken)).toEqual(broken);
  });

  it("drops tour steps that focus no primitive", () => {
    const spec: SceneSpec = {
      ...functionSpec(),
      tour: [
        { focus: "riemann", say: "Look" },
        { focus: "ghost", say: "Nope" },
      ],
    };
    expect(salvageSpec(spec).tour).toEqual([{ focus: "riemann", say: "Look" }]);
  });

  it("drops checks whose invariant does not parse and keeps the rest", () => {
    const base = functionSpec();
    const spec: SceneSpec = {
      ...base,
      model: { ...base.model, checks: [{ invariant: "1 +" }, { invariant: "x^2 >= 0" }, passing] },
    };
    expect(salvageSpec(spec).model.checks).toEqual([{ invariant: "x^2 >= 0" }, passing]);
  });

  it("never removes every check to pass a figure", () => {
    const base = functionSpec();
    const spec: SceneSpec = { ...base, model: { ...base.model, checks: [{ invariant: "1 +" }] } };
    const salvaged = salvageSpec(spec);
    expect(salvaged.model.checks).toEqual([]);
    const checked = verifyScene(salvaged, FIRST);
    expect(checked.ok).toBe(false);
    if (!checked.ok) expect(checked.paths).toContain("model.checks");
  });
});

describe("composer salvages a draft before its first verification", () => {
  it("accepts a draft with a stray primitive key without a repair call", async () => {
    const base = functionSpec();
    const stray: SceneSpec = {
      ...base,
      primitives: base.primitives.map((p, i) => (i === 0 ? { ...p, bogus: true } : p)),
    };
    expect(verifyScene(stray, FIRST).ok).toBe(false);
    const h = createHarness({
      scripts: {
        interpret_utterance: [{ json: interpretationOf() }],
        plan_turn: [{ json: planOf({ scene: newScene() }) }],
        compose_scene: [{ json: draftOf(stray) }],
      },
    });
    const out = await h.turn("What is an integral?");
    expect(h.tasks().filter((t) => t === "compose_scene")).toHaveLength(1);
    expect(out.events.map((e) => e.event)).not.toContain("scene.invalid");
    expect(out.result).toMatchObject({ status: "done", degraded: false });
  });
});
