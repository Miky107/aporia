import { describe, expect, it } from "vitest";
import type { ShowMeta } from "../../src/shared/types.js";
import { shownFocus, shownParams, shownText } from "./shown.js";

const meta = (over: Partial<ShowMeta> = {}): ShowMeta => ({
  project: "p",
  figure: 1,
  version: 1,
  spec: {},
  state: "exploring",
  trail: [],
  added: [],
  display: "inline",
  localization: { locale: "en" },
  ...over,
});

const prediction = {
  kind: "value",
  value: 3,
  label: "three",
  provenance: "person",
  at: "t",
} as const;

describe("shown state", () => {
  it("applies the agent's set over the known params only", () => {
    expect(shownParams(meta({ set: { angle: 30, ghost: 1 } }), { angle: 20 })).toEqual({
      angle: 30,
    });
    expect(shownParams(meta(), { angle: 20 })).toEqual({});
  });

  it("draws a numeric prediction only once revealed and only where the spec takes it", () => {
    const known = { prediction: 0, n: 2 };
    expect(shownParams(meta({ prediction }), known)).toEqual({ prediction: 3 });
    expect(shownParams(meta({ prediction, state: "predicted" }), known)).toEqual({});
    expect(shownParams(meta({ prediction }), { n: 2 })).toEqual({});
    expect(shownParams(meta({ prediction: { ...prediction, value: "up" } }), known)).toEqual({});
  });

  it("says the shown state in words, and the ids to highlight", () => {
    expect(shownText(meta({ set: { angle: 30 }, focus: ["lever.beam"] }))).toBe(
      "set angle = 30; focus lever.beam",
    );
    expect(shownText(undefined)).toBe("");
    expect(shownFocus(meta({ focus: ["a"] }))).toEqual(["a"]);
    expect(shownFocus(undefined)).toEqual([]);
  });
});

describe("live updates", () => {
  it("re-applies only the set or prediction that changed", async () => {
    const { appliedOf, changedParams, NOTHING_APPLIED } = await import("./shown.js");
    const known = { n: 1, prediction: 0 };
    const first = meta({ set: { n: 4 }, prediction: { ...prediction, value: 3 } });
    expect(changedParams(first, known, NOTHING_APPLIED)).toEqual({ prediction: 3, n: 4 });
    const before = appliedOf(first);
    expect(changedParams(first, known, before)).toEqual({});
    expect(
      changedParams(
        meta({ set: { n: 6 }, prediction: { ...prediction, value: 3 } }),
        known,
        before,
      ),
    ).toEqual({ n: 6 });
    expect(appliedOf(meta({ focus: ["a"] })).focus).toBe('["a"]');
  });
});
