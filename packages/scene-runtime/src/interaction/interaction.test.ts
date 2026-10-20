import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { NO_EXTENSIONS, type InteractionSpec } from "../spec-extensions.js";
import { interactionsFromSpec } from "./alias.js";
import { InteractionError } from "./errors.js";
import { MAX_DRAW_POINTS } from "./kinds.js";
import { createInteractionRuntime } from "./runtime.js";
import type { EvidenceEvent } from "./types.js";

/** A fixture without its id (the harness supplies one) and without its label (the harness supplies one). */
type Fixture = Omit<InteractionSpec, "id" | "label">;

function harness(specs: InteractionSpec[]) {
  const events: EvidenceEvent[] = [];
  const params: Record<string, number>[] = [];
  let t = 1000;
  const rt = createInteractionRuntime(specs, {
    momentId: "m1",
    now: () => (t += 10),
    setParams: (p) => params.push({ ...p }),
    emit: (e) => events.push(e),
  });
  return { rt, events, params };
}

const one = (spec: Fixture, raw: unknown) => harness([{ id: "i", label: "i", ...spec }]).rt.dispatch("i", raw).value;

describe("kinds", () => {
  it("slider clamps and snaps", () => {
    const s: Fixture = { kind: "slider", range: [0, 10], step: 2 };
    expect(one(s, 5.2)).toBe(6);
    expect(one(s, 99)).toBe(10);
    expect(one(s, -3)).toBe(0);
    expect(() => one(s, Number.NaN)).toThrow(InteractionError);
  });
  it("stepper picks nearest value", () => {
    expect(one({ kind: "stepper", values: [1, 2, 4, 8] }, 5)).toBe(4);
  });
  it("toggle as 0/1", () => {
    expect(one({ kind: "toggle" }, true)).toBe(1);
    expect(one({ kind: "toggle" }, false)).toBe(0);
    expect(() => one({ kind: "toggle" }, "x")).toThrow(InteractionError);
  });
  it("drag clamps number and pair", () => {
    expect(one({ kind: "drag", range: [0, 5] }, 9)).toBe(5);
    expect(one({ kind: "drag", range: [0, 5] }, [-1, 3])).toEqual([0, 3]);
  });
  it("select requires membership", () => {
    expect(one({ kind: "select", items: ["a", "b"] }, "b")).toBe("b");
    expect(one({ kind: "select", values: [1, 2] }, 2)).toBe(2);
    expect(() => one({ kind: "select", items: ["a"] }, "z")).toThrow(InteractionError);
  });
  it("order requires a permutation", () => {
    const s: Fixture = { kind: "order", items: ["a", "b", "c"] };
    expect(one(s, ["c", "a", "b"])).toEqual(["c", "a", "b"]);
    expect(() => one(s, ["a", "a", "b"])).toThrow(InteractionError);
    expect(() => one(s, ["a", "b"])).toThrow(InteractionError);
  });
  it("type truncates", () => {
    expect(one({ kind: "type", maxLength: 3 }, "abcdef")).toBe("abc");
  });
  it("draw flattens and bounds deterministically", () => {
    expect(one({ kind: "draw" }, [[0, 1], [2, 3]])).toEqual([0, 1, 2, 3]);
    const pts = Array.from({ length: 5000 }, (_, i) => [i, i * 2]);
    const v = one({ kind: "draw" }, pts) as number[];
    expect(v).toHaveLength(MAX_DRAW_POINTS * 2);
    expect(v.slice(0, 2)).toEqual([0, 0]);
    expect(v.slice(-2)).toEqual([4999, 9998]);
    expect(one({ kind: "draw" }, pts)).toEqual(v);
    expect(() => one({ kind: "draw" }, [[0, Number.POSITIVE_INFINITY]])).toThrow(InteractionError);
  });
});

describe("runtime", () => {
  it("emits typed evidence with injected clock and applies sets", () => {
    const { rt, events, params } = harness([
      { id: "a", label: "a", kind: "slider", sets: "n", range: [0, 10] },
      { id: "b", label: "b", kind: "select", items: ["x"], capture: "span", as: "prediction" },
    ]);
    rt.dispatch("a", 4);
    const e = rt.dispatch("b", "x");
    expect(params).toEqual([{ n: 4 }]);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ momentId: "m1", interactionId: "a", kind: "slider", value: 4, atMs: 1010, predictionRef: "b", testType: "I" });
    expect(e).toMatchObject({ testType: "I", atMs: 1020 });
    expect(rt.ids).toEqual(["a", "b"]);
  });
  it("dispatches by index when no id is declared", () => {
    const { rt, events } = harness([{ label: "first", kind: "toggle" }, { id: "named", label: "second", kind: "toggle" }]);
    expect(rt.ids).toEqual(["0", "named"]);
    expect(rt.dispatch(0, true).interactionId).toBe("0");
    expect(rt.dispatch("named", false).interactionId).toBe("named");
    expect(() => rt.dispatch(1, true)).toThrow(InteractionError);
    expect(events).toHaveLength(2);
  });
  it("capture only emits; probe carries probeValue; justification is J", () => {
    const { rt, params } = harness([
      { id: "t", label: "t", kind: "type", capture: "w", as: "justification" },
      { id: "p", label: "p", kind: "slider", as: "probe" },
    ]);
    expect(rt.dispatch("t", "porque").testType).toBe("J");
    expect(rt.dispatch("p", 0.5)).toMatchObject({ probeValue: 0.5, testType: "T" });
    expect(params).toEqual([]);
  });
  it("a free `as` name keeps the kind's evidence class", () => {
    const { rt } = harness([{ id: "s", label: "s", kind: "slider", as: "hypothesis" }]);
    expect(rt.dispatch("s", 0.2).testType).toBe("I");
  });
  it("is deterministic", () => {
    const run = () => harness([{ id: "a", label: "a", kind: "slider" }]).rt.dispatch("a", 0.3);
    expect(run()).toEqual(run());
  });
  it("throws on unknown id", () => {
    expect(() => harness([]).rt.dispatch("nope", 1)).toThrow(InteractionError);
  });
});

describe("alias", () => {
  it("maps the v1 control to one slider", () => {
    expect(interactionsFromSpec(NO_EXTENSIONS, { param: "n", range: [1, 9], step: 1, label: "n" })).toEqual([
      { id: "control", kind: "slider", sets: "n", range: [1, 9], step: 1, label: "n" },
    ]);
  });
  it("labels the control by its param when it has no label", () => {
    expect(interactionsFromSpec(NO_EXTENSIONS, { param: "k" })).toEqual([{ id: "control", kind: "slider", sets: "k", label: "k" }]);
  });
  it("declared interactions win; nothing yields none", () => {
    const declared: InteractionSpec = { id: "z", label: "z", kind: "toggle" };
    expect(interactionsFromSpec({ ...NO_EXTENSIONS, interaction: [declared] }, { param: "n" })).toEqual([declared]);
    expect(interactionsFromSpec(NO_EXTENSIONS)).toEqual([]);
  });
});

describe("properties", () => {
  it("slider output is finite and within bounds", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), fc.double({ min: -1e6, max: 1e6, noNaN: true }), fc.double({ min: 0, max: 1e6, noNaN: true }), fc.double({ min: 0.001, max: 100, noNaN: true }), (v, a, w, step) => {
        const out = one({ kind: "slider", range: [a, a + w], step }, v) as number;
        expect(Number.isFinite(out)).toBe(true);
        expect(out).toBeGreaterThanOrEqual(a);
        expect(out).toBeLessThanOrEqual(a + w);
      }),
    );
  });
  it("draw output is finite and bounded", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.double({ noNaN: true, noDefaultInfinity: true }), fc.double({ noNaN: true, noDefaultInfinity: true })), { maxLength: 2000 }), (pts) => {
        const out = one({ kind: "draw" }, pts) as number[];
        expect(out.length).toBeLessThanOrEqual(MAX_DRAW_POINTS * 2);
        expect(out.every(Number.isFinite)).toBe(true);
      }),
    );
  });
  it("drag stays within bounds", () => {
    fc.assert(fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (v) => {
      const out = one({ kind: "drag", range: [-2, 3] }, v) as number;
      expect(out >= -2 && out <= 3).toBe(true);
    }));
  });
});
