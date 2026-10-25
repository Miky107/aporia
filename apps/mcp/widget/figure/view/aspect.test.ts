import { describe, expect, it } from "vitest";
import { aspectOf } from "./aspect.js";
import { figureHeight } from "./stage.js";

const LEVER = {
  primitives: [
    { type: "illustration", id: "lever", viewBox: [400, 260], caption: "A lever lifting a load." },
    { type: "label-readout", id: "rise", value: "$rise", corner: "top-right" },
    { type: "callouts", id: "notes", items: [] },
  ],
};

describe("figure aspect", () => {
  it("reads the one drawing's viewBox, with the margins and the caption band around it", () => {
    expect(aspectOf(LEVER)).toEqual({ ratio: 400 / 260, padX: 24, padY: 46 });
    const bare = { primitives: [{ type: "illustration", id: "x", viewBox: [300, 300] }] };
    expect(aspectOf(bare)).toEqual({ ratio: 1, padX: 24, padY: 24 });
    expect(aspectOf({ primitives: [{ type: "sandbox", id: "s", code: "" }] })).toEqual({
      ratio: 1.5,
      padX: 0,
      padY: 0,
    });
  });

  it("has none when the canvas holds several areas, a split layout or a plot", () => {
    const twice = { primitives: [...LEVER.primitives, { type: "axes", id: "plot" }] };
    expect(aspectOf(twice)).toBeUndefined();
    const split = { ...LEVER, layout: { regions: [{ id: "a" }, { id: "b" }] } };
    expect(aspectOf(split)).toBeUndefined();
    expect(aspectOf({ primitives: [{ type: "axes", id: "plot" }] })).toBeUndefined();
    expect(
      aspectOf({ primitives: [{ type: "illustration", id: "x", viewBox: [0, 10] }] }),
    ).toBeUndefined();
    expect(aspectOf(undefined)).toBeUndefined();
  });

  it("sizes the stage to the drawing instead of the width-based box, leaving no band under the caption", () => {
    const aspect = aspectOf(LEVER);
    expect(figureHeight(390)).toBe(359);
    expect(figureHeight(390, Infinity, aspect)).toBe(284);
    expect(figureHeight(736, 620, aspect)).toBe(509);
    expect(figureHeight(1400, 620, aspect)).toBe(620);
    expect(figureHeight(390, 240, aspect)).toBe(240);
  });
});
it("reserves the declared aspect of a native stage through host re-layout", () => {
  expect(aspectOf({ primitives: [{ id: "s", type: "stage", aspect: 0.9 }] })).toEqual({
    ratio: 0.9,
    padX: 0,
    padY: 0,
  });
});
