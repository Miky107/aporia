import { describe, expect, it } from "vitest";
import type { ShowMeta } from "../../../src/shared/types.js";
import { flagsOf, INITIAL, reduce, showOf, TRAIL_LIMIT, type FigureModel } from "./machine.js";

const meta = (over: Partial<ShowMeta> = {}): ShowMeta => ({
  project: "p",
  figure: 1,
  version: 1,
  spec: {},
  state: "question",
  trail: [],
  added: [],
  display: "inline",
  localization: { locale: "en" },
  ...over,
});

const shown = (over: Partial<ShowMeta> = {}, extra: { newerVersion?: number } = {}): FigureModel =>
  reduce(INITIAL, {
    type: "show",
    meta: meta(over),
    title: "Area",
    question: "How much?",
    ...extra,
  });

const prediction = {
  kind: "value",
  value: 2,
  label: "twice",
  provenance: "person",
  at: "t",
} as const;

describe("figure state machine", () => {
  it("starts loading with a skeleton and nothing to touch", () => {
    expect(flagsOf(INITIAL)).toEqual({ skeleton: true, interactive: false, olderNotice: false });
  });

  it("keeps the object's controls away until the reveal, prediction recorded or not", () => {
    expect(flagsOf(shown()).interactive).toBe(false);
    const predicted = shown({ state: "predicted", prediction });
    expect(predicted.prediction?.label).toBe("twice");
    expect(flagsOf(predicted).interactive).toBe(false);
    expect(flagsOf(shown({ state: "exploring" })).interactive).toBe(true);
  });

  it("marks an older version and reads figure_state results", () => {
    expect(flagsOf(shown({}, { newerVersion: 2 })).olderNotice).toBe(true);
    const e = showOf({ ...meta(), title: "T", question: "?", newerVersion: 3 });
    expect(e).toMatchObject({ title: "T", question: "?", newerVersion: 3 });
  });

  it("keeps the degradation across a refresh of the same version, drops it on another", () => {
    const degraded = reduce(shown(), { type: "degrade", reason: "no WebGL" });
    expect(reduce(degraded, { type: "show", meta: meta(), title: "A" }).degraded).toBe("no WebGL");
    expect(
      reduce(degraded, { type: "show", meta: meta({ version: 2 }), title: "A" }).degraded,
    ).toBeUndefined();
  });

  it("bounds the trail and records failure", () => {
    let m = shown({ state: "exploring" });
    for (let i = 0; i < TRAIL_LIMIT + 5; i += 1)
      m = reduce(m, { type: "moved", step: { control: "s", value: i, at: "t" } });
    expect(m.trail).toHaveLength(TRAIL_LIMIT);
    expect(reduce(m, { type: "fail" }).phase).toBe("error");
    expect(reduce(m, { type: "loading" })).toBe(INITIAL);
  });
});

describe("live updates", () => {
  it("keep the person's trail on the same version and take the server's on a new one", async () => {
    const { liveOf } = await import("./machine.js");
    const step = { control: "n", value: 4, at: "t" };
    const moved = reduce(shown(), { type: "moved", step });
    const same = reduce(moved, liveOf({ ...meta({ state: "exploring" }), title: "Area" }));
    expect(same.trail).toEqual([step]);
    expect(same.phase).toBe("exploring");
    const next = reduce(moved, liveOf({ ...meta({ version: 2 }), title: "Area" }));
    expect(next.trail).toEqual([]);
  });
});
