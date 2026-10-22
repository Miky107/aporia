import { describe, expect, it } from "vitest";
import type { ShowMeta } from "../../../src/shared/types.js";
import { flagsOf, INITIAL, reduce, TRAIL_LIMIT, type FigureModel } from "./machine.js";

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

const draft = { kind: "value", value: 2, label: "×2" } as const;
const prediction = { ...draft, provenance: "person-figure", at: "t" } as const;

describe("figure state machine prediction flow", () => {
  it("starts loading with a skeleton and locked controls", () => {
    expect(flagsOf(INITIAL)).toMatchObject({
      skeleton: true,
      controlsLocked: true,
      showFix: false,
    });
  });

  it("asks: commit shown, enabled only with a draft", () => {
    const asked = shown();
    expect(flagsOf(asked)).toMatchObject({
      showFix: true,
      fixEnabled: false,
      controlsLocked: true,
      showPredict: true,
    });
    const drafted = reduce(asked, { type: "draft", draft });
    expect(flagsOf(drafted).fixEnabled).toBe(true);
    expect(flagsOf(reduce(drafted, { type: "draft", draft: undefined })).fixEnabled).toBe(false);
  });

  it("commits, shows the mark, then explores with controls unlocked", () => {
    const committing = reduce(reduce(shown(), { type: "draft", draft }), { type: "commit" });
    expect(committing.committing).toBe(true);
    expect(flagsOf(committing).fixEnabled).toBe(false);
    const marked = reduce(committing, { type: "committed", prediction, truth: 4 });
    expect(marked.phase).toBe("predicted");
    expect(flagsOf(marked)).toMatchObject({ controlsLocked: true, showPredictionMark: true });
    const done = reduce(marked, { type: "reveal" });
    expect(done.phase).toBe("exploring");
    expect(reduce(done, { type: "reveal" })).toBe(done);
    expect(done.truth).toBe(4);
    expect(done.draft).toBeUndefined();
    expect(flagsOf(done)).toMatchObject({
      controlsLocked: false,
      showFix: false,
      showPredictionMark: true,
    });
  });

  it("ignores commit without a draft and keeps the draft on failure", () => {
    expect(reduce(shown(), { type: "commit" }).committing).toBe(false);
    const failed = reduce(reduce(reduce(shown(), { type: "draft", draft }), { type: "commit" }), {
      type: "commitFailed",
      notice: "x",
    });
    expect(failed).toMatchObject({ committing: false, notice: "x", draft });
  });
});

describe("figure state machine versions and trail", () => {
  it("an older version is read-only", () => {
    const older = shown({}, { newerVersion: 2 });
    expect(flagsOf(older)).toMatchObject({
      olderNotice: true,
      showFix: false,
      showPredict: false,
      lockHint: undefined,
    });
    expect(reduce(older, { type: "draft", draft }).draft).toBeUndefined();
  });

  it("shows a predicted figure (from chat) with the mark and locked controls", () => {
    const p = shown({ state: "predicted", prediction: { ...prediction, provenance: "person" } });
    expect(flagsOf(p)).toMatchObject({
      showPredictionMark: true,
      controlsLocked: true,
      showFix: false,
      lockHint: "widget.lockedReveal",
    });
  });

  it("keeps the draft across a refresh of the same version, drops it on another", () => {
    const drafted = reduce(shown(), { type: "draft", draft });
    expect(reduce(drafted, { type: "show", meta: meta(), title: "Área" }).draft).toEqual(draft);
    expect(
      reduce(drafted, { type: "show", meta: meta({ version: 2 }), title: "Área" }).draft,
    ).toBeUndefined();
  });

  it("bounds the trail and records degradation and failure", () => {
    let m = shown({ state: "exploring" });
    for (let i = 0; i < TRAIL_LIMIT + 5; i += 1)
      m = reduce(m, { type: "moved", step: { control: "s", value: i, at: "t" } });
    expect(m.trail).toHaveLength(TRAIL_LIMIT);
    expect(reduce(m, { type: "degrade", reason: "no WebGL" }).degraded).toBe("no WebGL");
    expect(reduce(m, { type: "fail", notice: "boom" }).phase).toBe("error");
    expect(reduce(m, { type: "loading" })).toBe(INITIAL);
  });
});
