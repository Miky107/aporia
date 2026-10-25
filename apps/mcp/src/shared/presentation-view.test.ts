import { expect, it } from "vitest";
import type { ShowMeta, FigureViewState } from "./types.js";
import { presentationView } from "./presentation-view.js";
function meta(presentation: string, detailCamera = true): ShowMeta {
  return {
    project: "test",
    figure: 1,
    version: 1,
    state: "exploring",
    trail: [],
    added: [],
    display: "inline",
    localization: { locale: "en" },
    presentation,
    spec: {
      presentation: {
        initial: "overview",
        states: {
          overview: {},
          detail: detailCamera
            ? { stageCameras: { "s.view": { position: [0, 0, 3], target: [0, 0, 0] } } }
            : {},
        },
      },
    },
  };
}
const view: FigureViewState = {
  selection: ["s.point"],
  cameras: { "s._camera.view": { position: [0, 0, 10], target: [0, 0, 0] } },
};
it("lets an explicit native camera request supersede the saved user camera", () => {
  expect(presentationView(view, meta("overview"), meta("detail"))).toEqual({
    selection: view.selection,
    cameras: {},
  });
});
it("retains reader framing for progression without a camera cue and repeated metadata", () => {
  expect(presentationView(view, meta("overview"), meta("detail", false))).toBe(view);
  expect(presentationView(view, meta("detail"), meta("detail"))).toBe(view);
  expect(presentationView(view, undefined, meta("detail"))).toBe(view);
});
it("retains edited quantities on reopen and clears their holds for a new requested presentation", () => {
  const edited = { parameters: ["p"] };
  expect(presentationView(edited, undefined, meta("detail"))).toBe(edited);
  expect(presentationView(edited, meta("detail"), meta("detail"))).toBe(edited);
  expect(presentationView(edited, meta("overview"), meta("detail"))).toEqual({ parameters: [] });
  expect(
    presentationView(
      edited,
      { ...meta("overview"), presentationRevision: 1 },
      { ...meta("overview"), presentationRevision: 3 },
    ),
  ).toEqual({ parameters: [] });
});
it("gives a newly requested state param cue priority even when its number repeats", async () => {
  const { presentationParamChanged } = await import("./presentation-view.js");
  const before = {
      ...meta("overview"),
      spec: {
        presentation: {
          initial: "overview",
          states: { overview: { params: { p: 1 } }, detail: { params: { p: 1 } } },
        },
      },
    },
    after = { ...before, presentation: "detail" };
  expect(presentationParamChanged(before, after, "p")).toBe(true);
  expect(presentationParamChanged(before, before, "p")).toBe(false);
  expect(presentationParamChanged(before, after, "other")).toBe(false);
});
