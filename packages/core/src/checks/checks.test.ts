import { describe, expect, it } from "vitest";
import { riemannSpec } from "../scene/testing/fixtures.js";
import { runChecks, type CheckableModel, type CheckResult, type CheckSpec } from "./index.js";

const model = (checks: CheckSpec[], extra: Partial<CheckableModel> = {}): CheckableModel => ({
  ...riemannSpec.model,
  ...extra,
  checks,
});
const only = (check: CheckSpec, extra: Partial<CheckableModel> = {}): CheckResult => {
  const [result] = runChecks(model([check], extra));
  if (!result) throw new Error("no result");
  return result;
};

describe("runChecks: the Riemann example", () => {
  it("passes both checks of the Riemann example", () => {
    const results = runChecks(riemannSpec.model);
    expect(results.map((r) => [r.kind, r.ok])).toEqual([
      ["point", true],
      ["invariant", true],
    ]);
  });
});

describe("point checks", () => {
  it("fails outside the tolerance and passes inside", () => {
    expect(only({ at: { x: 1 }, expect: { y: 1.5 }, tol: 1e-9 }).ok).toBe(false);
    expect(only({ at: { x: 1 }, expect: { y: 1.5 }, tol: 1 }).ok).toBe(true);
  });
  it("uses the default tolerance", () => {
    expect(only({ at: { x: 1 }, expect: { y: 1 + 1e-9 } }).ok).toBe(true);
  });
  it("maps non-variable `at` keys to params", () => {
    expect(only({ at: { x: 2, k: 3 }, expect: { y: 12 } }, { expr: "$k * x^2" }).ok).toBe(true);
  });
  it("reports expression errors with their code", () => {
    const r = only({ at: { x: 0 }, expect: { y: 0 } }, { expr: "1/x" });
    expect(r).toMatchObject({ ok: false, errorCode: "division_by_zero" });
  });
  it("reports a missing or invalid expression and unsupported keys", () => {
    expect(only({ at: { x: 0 }, expect: { y: 0 } }, { expr: undefined }).ok).toBe(false);
    expect(only({ at: { x: 0 }, expect: { y: 0 } }, { expr: "1 +" })).toMatchObject({
      ok: false,
      errorCode: "syntax",
    });
    expect(only({ at: { x: 0 }, expect: { z: 0 } }).message).toContain("unsupported");
  });
});

describe("invariant checks", () => {
  it("holds for Riemann left sums of an increasing function on [0, 2]", () => {
    expect(only({ invariant: "riemann_left(n) <= integral" }).ok).toBe(true);
  });
  it("fails for the opposite direction", () => {
    const r = only({ invariant: "riemann_left(n) >= integral + 0.5" });
    expect(r.ok).toBe(false);
    expect(r.message).toContain("fails at sample");
  });
  it.each([
    ["f(1) == 1", true],
    ["f(1) != 1", false],
    ["f(2) > f(1)", true],
    ["f(1) < f(1)", false],
    ["f(1) + 1", true],
    ["f(1) - 1", false],
  ])("evaluates '%s'", (invariant, expected) => {
    expect(only({ invariant }).ok).toBe(expected);
  });
  it("samples the model variable across the domain", () => {
    expect(only({ invariant: "x^2 >= 0" }).ok).toBe(true);
    expect(only({ invariant: "x < 1.5" }).ok).toBe(false);
  });
  it("reports syntax and evaluation errors", () => {
    expect(only({ invariant: "1 +" })).toMatchObject({ ok: false, errorCode: "syntax" });
    expect(only({ invariant: "1 / 0 < 1" })).toMatchObject({
      ok: false,
      errorCode: "division_by_zero",
    });
  });
  it("works without model.domain", () => {
    expect(only({ invariant: "x^2 >= 0" }, { domain: undefined }).ok).toBe(true);
  });
  it("reads a declared $param across its range and a derived value from it, in a custom model", () => {
    const friction: Partial<CheckableModel> = {
      kind: "custom",
      expr: undefined,
      params: { mu: { init: 0.3, range: [0.1, 0.9] }, m: 2 },
      derived: { normal: "$m * 9.8", friction: "$mu * $m * 9.8" },
    };
    expect(only({ invariant: "$friction <= $normal" }, friction).ok).toBe(true);
    const mu = only({ invariant: "$mu >= 0.5" }, friction);
    expect(mu).toMatchObject({ ok: false });
    expect(mu.message).toContain("sample 0");
    const theta = only({ invariant: "$theta > 0" }, friction);
    expect(theta).toMatchObject({ ok: false });
    expect(theta.message).toContain("unknown parameter '$theta'");
  });
  it("evaluates a point check with the params it leaves out at their init", () => {
    expect(
      only(
        { at: { x: 2 }, expect: { y: 12 } },
        { expr: "$k * x^2", params: { k: { init: 3, range: [1, 5] } } },
      ).ok,
    ).toBe(true);
  });
});

const graph = (
  edges: [string, string][],
  extra: Record<string, unknown> = {},
): Partial<CheckableModel> => ({
  kind: "graph",
  data: {
    nodes: [
      { id: "a", tokens: [0] },
      { id: "b", tokens: [1] },
      { id: "c", tokens: [2] },
      7,
      { id: 3 },
    ],
    edges: edges.map(([from, to]) => ({ from, to })),
    tokens: 3,
    ...extra,
  },
});
const structural = (
  kind: "acyclic" | "connected" | "spans_all_tokens" | "ordered",
  extra: Partial<CheckableModel>,
): CheckResult => only({ structure: kind }, extra);

describe("structural checks", () => {
  it("acyclic", () => {
    expect(
      structural(
        "acyclic",
        graph([
          ["a", "b"],
          ["b", "c"],
        ]),
      ).ok,
    ).toBe(true);
    expect(
      structural(
        "acyclic",
        graph([
          ["a", "b"],
          ["b", "a"],
        ]),
      ).ok,
    ).toBe(false);
  });
  it("connected", () => {
    expect(
      structural(
        "connected",
        graph([
          ["a", "b"],
          ["c", "b"],
        ]),
      ).ok,
    ).toBe(true);
    expect(structural("connected", graph([["a", "b"]])).message).toContain("2 of 3");
    expect(structural("connected", { data: {} }).ok).toBe(true);
  });
  it("spans_all_tokens", () => {
    expect(structural("spans_all_tokens", graph([])).ok).toBe(true);
    expect(
      structural("spans_all_tokens", graph([], { tokens: ["x", "y", "z", "w"] })).message,
    ).toContain("3");
    expect(structural("spans_all_tokens", { data: undefined }).ok).toBe(true);
  });
});

describe("structural checks — timelines", () => {
  it("ordered", () => {
    const events = (list: Record<string, unknown>[]): Partial<CheckableModel> => ({
      kind: "timeline",
      data: { events: list },
    });
    expect(structural("ordered", events([{ at: 1 }, { at: 1 }, { at: 3 }])).ok).toBe(true);
    expect(
      structural(
        "ordered",
        events([
          { order: 2, at: 9 },
          { order: 5, at: 1 },
        ]),
      ).ok,
    ).toBe(true);
    expect(structural("ordered", events([{ at: "1914" }, { at: "1939" }])).ok).toBe(true);
    expect(structural("ordered", events([{ at: 3 }, { at: 1 }])).message).toContain("events[1]");
    expect(structural("ordered", events([{ at: 1 }, { label: "x" }])).ok).toBe(false);
    expect(structural("ordered", events([{ at: 1 }, { at: "2" }])).ok).toBe(false);
    expect(structural("ordered", { data: {} }).ok).toBe(true);
    expect(structural("ordered", { data: undefined }).ok).toBe(true);
  });
});

describe("structural checks — options and unknown structures", () => {
  it("runs extra structural checks from options after declared ones", () => {
    const results = runChecks(model([{ at: { x: 1 }, expect: { y: 1 } }], graph([["a", "b"]])), {
      structural: ["acyclic", "connected"],
    });
    expect(results.map((r) => [r.index, r.kind, r.ok])).toEqual([
      [0, "point", true],
      [1, "structural", true],
      [2, "structural", false],
    ]);
  });
  it("rejects an unknown structure", () => {
    expect(only({ structure: "round" as "acyclic" }).ok).toBe(false);
  });
});

describe("malformed checks", () => {
  it("fails a check that declares nothing", () => {
    expect(only({}).ok).toBe(false);
  });
});
