import { describe, expect, it } from "vitest";
import type { SceneSpec } from "../contracts.js";
import { RULES, validateScene } from "./index.js";
import { FAILING_FIGURES } from "./testing/figure-fixtures.js";
import { catalog, riemannSpec } from "./testing/fixtures.js";
import { FACTS, FAILING_V2, SOURCES, timelineSpec } from "./testing/grounded-fixtures.js";

type Primitive = SceneSpec["primitives"][number];
const withPrimitives = (...extra: Primitive[]): SceneSpec => ({
  ...riemannSpec,
  primitives: [...riemannSpec.primitives, ...extra],
});
const replaceAt = (index: number, p: Primitive): SceneSpec => ({
  ...riemannSpec,
  primitives: riemannSpec.primitives.map((q, i) => (i === index ? p : q)),
});
const readout = (id: string): Primitive => ({ type: "label-readout", id, value: "1" });
const tone = (id: string, t: string): Primitive => ({ type: "point", id, on: "ax", tone: t });

type Probe = NonNullable<NonNullable<SceneSpec["question"]>["probe"]>;
const withQuestion = (probe: Probe): SceneSpec => ({
  ...riemannSpec,
  question: { text: "Does it rise or fall?", expects: { kind: "direction" }, probe },
});

/** One failing spec per rule id. */
const FAILING: Readonly<Record<string, SceneSpec>> = {
  "max-primitives": withPrimitives(
    ...Array.from({ length: 9 }, (_, i) => ({ type: "point", id: `p${String(i)}`, on: "ax" })),
  ),
  "max-readouts": withPrimitives(...["r1", "r2", "r3", "r4", "r5"].map(readout)),
  "max-prediction-overlays": withPrimitives(
    { type: "prediction-overlay", id: "o1" },
    { type: "prediction-overlay", id: "o2" },
  ),
  "max-tones": withPrimitives(tone("t1", "tension"), tone("t2", "muted")),
  "unique-ids": withPrimitives({ type: "point", id: "f", on: "ax" }),
  "known-primitive-type": withPrimitives({ type: "teleporter", id: "tp" }),
  "one-frame": withPrimitives({ type: "grid", id: "g2" }),
  "mark-needs-frame": replaceAt(1, { type: "curve", id: "f", of: "model" }),
  "on-references-frame": replaceAt(1, { type: "curve", id: "f", of: "model", on: "nowhere" }),
  "frame-compatible": withPrimitives({ type: "curve", id: "c2", of: "model", on: "sum" }),
  "binding-param-is-control": { ...riemannSpec, bindings: [{ param: "k", to: ["riemann.n"] }] },
  "binding-target-exists": {
    ...riemannSpec,
    bindings: [{ param: "n", to: ["ghost.n", "bad", "riemann.nope"] }],
  },
  "binding-prop-bindable": { ...riemannSpec, bindings: [{ param: "n", to: ["f.on"] }] },
  "model-expr-parses": { ...riemannSpec, model: { ...riemannSpec.model, expr: "x ^ ^" } },
  "prop-expr-parses": replaceAt(1, { type: "curve", id: "f", of: "x +", on: "ax" }),
  "params-declared": replaceAt(1, { type: "curve", id: "f", of: "$q * x", on: "ax" }),
  "control-range-ordered": {
    ...riemannSpec,
    interaction: [{ kind: "slider", sets: "n", label: "n", range: [5, 1] }],
  },
  "tour-focus-exists": {
    ...riemannSpec,
    tour: { steps: [{ id: "s1", focus: ["ghost"], caption: "look" }] },
  },
  "under-references-primitive": replaceAt(2, {
    type: "area",
    id: "riemann",
    under: "ghost",
    on: "ax",
  }),
  "tone-when-tones": withPrimitives({
    type: "point",
    id: "tw",
    on: "ax",
    toneWhen: { when: "$n > 2", then: "nope" },
  }),
  "probe-valid": withQuestion({ order: "events", bogus: 1 } as unknown as Probe),
  ...FAILING_V2,
  ...FAILING_FIGURES,
};

describe("validateScene", () => {
  it("accepts the Riemann example", () => {
    expect(validateScene(riemannSpec, catalog)).toEqual({ ok: true, violations: [] });
  });

  it("accepts a freely composed version 2 timeline with sources and facts", () => {
    expect(validateScene(timelineSpec, catalog, { sources: SOURCES, facts: FACTS })).toEqual({
      ok: true,
      violations: [],
    });
  });

  it("covers every rule with a failing spec", () => {
    expect(Object.keys(FAILING).sort()).toEqual(RULES.map((r) => r.id).sort());
  });

  it("has unique rule ids", () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });

  describe.each(RULES.map((r) => r.id))("rule %s", (id) => {
    const rule = RULES.find((r) => r.id === id);
    const ruleCatalog =
      id === "max-tones" ? { ...catalog, rules: { ...catalog.rules, maxTones: 1 } } : catalog;
    const env = { catalog: ruleCatalog, sources: SOURCES, facts: FACTS };

    it("passes on a valid spec", () => {
      expect(rule?.check(riemannSpec, env)).toEqual([]);
    });

    it("reports a violation on a failing spec", () => {
      const spec = FAILING[id];
      const violations = spec ? (rule?.check(spec, env) ?? []) : [];
      expect(violations.length).toBeGreaterThan(0);
      expect(violations.every((v) => v.rule === id && v.path !== "" && v.message !== "")).toBe(
        true,
      );
    });
  });

  it("reports violations through validateScene and honours custom rules", () => {
    const result = validateScene(FAILING["unique-ids"] as SceneSpec, catalog);
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.rule)).toContain("unique-ids");
    expect(validateScene(riemannSpec, catalog, { rules: [] }).ok).toBe(true);
  });

  it("max-controls reports when the catalog allows zero controls", () => {
    const strict = { ...catalog, rules: { ...catalog.rules, maxControls: 0 } };
    expect(validateScene(riemannSpec, strict).violations.map((v) => v.rule)).toContain(
      "max-controls",
    );
  });

  it("is lenient when disabled flags are off", () => {
    const lax = {
      ...catalog,
      rules: { ...catalog.rules, oneFrameUnlessSelfFramed: false, everyMarkNeedsFrame: false },
    };
    expect(
      validateScene(FAILING["one-frame"] as SceneSpec, lax).violations.map((v) => v.rule),
    ).not.toContain("one-frame");
    expect(
      validateScene(FAILING["mark-needs-frame"] as SceneSpec, lax).violations.map((v) => v.rule),
    ).not.toContain("mark-needs-frame");
  });
});

describe("primitive references in expression props", () => {
  it("does not parse `<id>.<prop>` readout values as expressions", () => {
    const spec = replaceAt(3, { type: "label-readout", id: "sum", value: "riemann.value" });
    expect(validateScene(spec, catalog).ok).toBe(true);
  });
});

describe("question.probe", () => {
  const messages = (probe: Probe) =>
    validateScene(withQuestion(probe), catalog).violations.map((v) => v.message);

  it.each<[string, Probe]>([
    ["direction", { readout: "sum", param: "n", from: 1, to: 2 }],
    ["order", { order: "events" }],
    ["span_ref", { span: [0, 4] }],
    ["form", { lookup: "form" }],
  ])("accepts the %s variant", (_name, probe) => {
    expect(validateScene(withQuestion(probe), catalog).ok).toBe(true);
  });

  it("accepts a spec without probe", () => {
    expect(
      validateScene(
        { ...riemannSpec, question: { text: "¿?", expects: { kind: "value" } } },
        catalog,
      ).ok,
    ).toBe(true);
  });

  it("rejects unknown probe keys", () => {
    expect(messages({ order: "events", bogus: 1 } as unknown as Probe)).toEqual([
      "unknown probe key 'bogus'",
    ]);
  });

  it("rejects mixed or partial variants", () => {
    expect(messages({ order: "events", lookup: "x" })).toHaveLength(1);
    expect(messages({ readout: "sum", param: "n" })).toHaveLength(1);
    expect(messages({})).toHaveLength(1);
  });
});

it("keeps neutral grey outside the hue budget", () => {
  const spec = withPrimitives(tone("neutral", "muted"), tone("conflict", "tension"));
  expect(validateScene(spec, catalog).violations.some((v) => v.rule === "max-tones")).toBe(false);
  const strict = { ...catalog, rules: { ...catalog.rules, maxTones: 1 } };
  expect(validateScene(spec, strict).violations.some((v) => v.rule === "max-tones")).toBe(true);
});
