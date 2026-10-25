import { expect, it } from "vitest";
import type { ShowMeta, FigureViewState } from "../../src/shared/types.js";
import { readerContinuity } from "./reader-continuity.js";
import { INITIAL, showOf, reduce, type FigureModel } from "./state/machine.js";
function model(
  version: number,
  options: {
    max?: number;
    question?: string;
    set?: Record<string, number>;
    presentation?: string;
  } = {},
): FigureModel {
  const meta: ShowMeta = {
    project: "test",
    figure: 1,
    version,
    state: "exploring",
    presentation: options.presentation ?? "a",
    trail: [],
    added: [],
    display: "inline",
    localization: { locale: "en" },
    spec: {
      version: "2",
      presentation: { initial: "a", states: { a: { params: { p: 1 } }, b: { params: { p: 1 } } } },
      model: {
        kind: "custom",
        params: {
          p: { init: 1, range: [0, options.max ?? 10] },
          phase: { init: 0, range: [0, 1], owner: "agent" },
        },
      },
      primitives: [
        {
          id: "s",
          type: "stage",
          composition: {
            viewports: [{ id: "v", mode: "3d", box: [0, 0, 390, 300] }],
            nodes: [{ id: "point", kind: "circle" }],
          },
        },
      ],
      ...(options.question ? { question: { text: options.question } } : {}),
    },
    ...(options.set ? { set: options.set } : {}),
  };
  return reduce(INITIAL, showOf({ ...meta, title: "Figure" }));
}
it("carries latest compatible reader data without replacing explicit authored changes", () => {
  const prior = { ...model(1, { set: { p: 1 } }), trail: [{ control: "p", value: 4, at: "now" }] };
  const view: FigureViewState = {
    selection: ["s.point"],
    cameras: { "s._camera.v": { position: [0, 0, 5], target: [0, 0, 0] } },
  };
  const latest = readerContinuity(
    { model: prior, params: { p: 4, phase: 1 }, view },
    model(2, { set: { p: 1 } }),
  );
  expect(latest.params).toEqual({ p: 4 });
  expect(latest.model.trail).toEqual(prior.trail);
  expect(latest.view).toEqual(view);
  expect(latest.model.meta?.set).toEqual({ p: 1 });
  expect(
    readerContinuity({ model: prior, params: { p: 4 }, view }, model(2, { set: { p: 6 } })).params,
  ).toEqual({});
});
it("restarts incompatible quantities, questions and read-only version navigation", () => {
  const prior = model(1),
    snapshot = { model: prior, params: { p: 4 }, view: { selection: ["s.point"] } };
  expect(readerContinuity(snapshot, model(2, { max: 3 })).params).toEqual({});
  expect(readerContinuity(snapshot, model(2, { question: "Another relationship" })).view).toEqual(
    {},
  );
  expect(readerContinuity(snapshot, { ...model(2), newerVersion: 3 }).params).toEqual({});
  expect(
    readerContinuity({ ...snapshot, model: { ...prior, newerVersion: 2 } }, model(2)).params,
  ).toEqual({});
});

it("honors a new presentation cue even when its requested value repeats", () => {
  const snapshot = { model: model(1, { set: { p: 1 } }), params: { p: 4 }, view: {} };
  expect(readerContinuity(snapshot, model(2, { set: { p: 1 }, presentation: "b" })).params).toEqual(
    {},
  );
  expect(readerContinuity(snapshot, model(2, { set: { p: 1 }, presentation: "a" })).params).toEqual(
    { p: 4 },
  );
});
