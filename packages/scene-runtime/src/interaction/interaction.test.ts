import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { InteractionSpec } from "../spec-extensions.js";
import { InteractionError } from "./errors.js";
import { MAX_DRAW_POINTS } from "./kinds.js";
import { createInteractionRuntime } from "./runtime.js";

/** A fixture without its id (the harness supplies one) and without its label (the harness supplies one). */
type Fixture = Omit<InteractionSpec, "id" | "label">;

function harness(specs: InteractionSpec[]) {
  const params: Record<string, number>[] = [];
  const rt = createInteractionRuntime(specs, { setParams: (p) => params.push({ ...p }) });
  return { rt, params };
}

const one = (spec: Fixture, raw: unknown) =>
  harness([{ id: "i", label: "i", ...spec }]).rt.dispatch("i", raw).value;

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
    expect(
      one({ kind: "draw" }, [
        [0, 1],
        [2, 3],
      ]),
    ).toEqual([0, 1, 2, 3]);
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
  it("returns the event and applies sets", () => {
    const { rt, params } = harness([
      { id: "a", label: "a", kind: "slider", sets: "n", range: [0, 10] },
      { id: "b", label: "b", kind: "select", items: ["x"], capture: "span", as: "prediction" },
    ]);
    expect(rt.dispatch("a", 4)).toEqual({
      interactionId: "a",
      kind: "slider",
      value: 4,
      predictionRef: "b",
    });
    expect(rt.dispatch("b", "x")).toMatchObject({ interactionId: "b", value: "x" });
    expect(params).toEqual([{ n: 4 }]);
    expect(rt.ids).toEqual(["a", "b"]);
  });
  it("dispatches by index when no id is declared", () => {
    const { rt } = harness([
      { label: "first", kind: "toggle" },
      { id: "named", label: "second", kind: "toggle" },
    ]);
    expect(rt.ids).toEqual(["0", "named"]);
    expect(rt.dispatch(0, true).interactionId).toBe("0");
    expect(rt.dispatch("named", false).interactionId).toBe("named");
    expect(() => rt.dispatch(1, true)).toThrow(InteractionError);
  });
  it("a capture sets nothing; a probe carries probeValue", () => {
    const { rt, params } = harness([
      { id: "t", label: "t", kind: "type", capture: "w", as: "justification" },
      { id: "p", label: "p", kind: "slider", as: "probe" },
    ]);
    expect(rt.dispatch("t", "porque")).toEqual({
      interactionId: "t",
      kind: "type",
      value: "porque",
    });
    expect(rt.dispatch("p", 0.5)).toMatchObject({ probeValue: 0.5 });
    expect(params).toEqual([]);
  });
  it("is deterministic", () => {
    const run = () => harness([{ id: "a", label: "a", kind: "slider" }]).rt.dispatch("a", 0.3);
    expect(run()).toEqual(run());
  });
  it("throws on unknown id", () => {
    expect(() => harness([]).rt.dispatch("nope", 1)).toThrow(InteractionError);
  });
});

describe("properties", () => {
  it("slider output is finite and within bounds", () => {
    fc.assert(
      fc.property(
        fc.double({ noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: -1e6, max: 1e6, noNaN: true }),
        fc.double({ min: 0, max: 1e6, noNaN: true }),
        fc.double({ min: 0.001, max: 100, noNaN: true }),
        (v, a, w, step) => {
          const out = one({ kind: "slider", range: [a, a + w], step }, v) as number;
          expect(Number.isFinite(out)).toBe(true);
          expect(out).toBeGreaterThanOrEqual(a);
          expect(out).toBeLessThanOrEqual(a + w);
        },
      ),
    );
  });
  it("draw output is finite and bounded", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.double({ noNaN: true, noDefaultInfinity: true }),
            fc.double({ noNaN: true, noDefaultInfinity: true }),
          ),
          { maxLength: 2000 },
        ),
        (pts) => {
          const out = one({ kind: "draw" }, pts) as number[];
          expect(out.length).toBeLessThanOrEqual(MAX_DRAW_POINTS * 2);
          expect(out.every(Number.isFinite)).toBe(true);
        },
      ),
    );
  });
  it("drag stays within bounds", () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (v) => {
        const out = one({ kind: "drag", range: [-2, 3] }, v) as number;
        expect(out >= -2 && out <= 3).toBe(true);
      }),
    );
  });
});

it("keeps runtime setters aligned with their cropped model-grid controls", () => {
  const sets: unknown[] = [];
  const rt = createInteractionRuntime(
    [{ id: "p", kind: "slider", sets: "p", label: "Quantity", range: [0.03, 0.35], step: 0.03 }],
    {
      setParams: (p) => {
        sets.push(p);
      },
    },
    { p: { init: 0.2, range: [0, 1], step: 0.1 } },
  );
  expect(rt.dispatch("p", 0.1).value).toBe(0.1);
  expect(rt.dispatch("p", 0.35).value).toBe(0.3);
  expect(sets).toEqual([{ p: 0.1 }, { p: 0.3 }]);
});
