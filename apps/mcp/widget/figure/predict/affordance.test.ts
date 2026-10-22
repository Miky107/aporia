import { describe, expect, it } from "vitest";
import { affordanceOf, onFigure, optionsOf, UI_OF } from "./affordance.js";

const spec = (expects: object, extra: object = {}): object => ({
  question: { text: "?", expects, ...extra },
});

describe("prediction affordance kinds", () => {
  it("maps every expected kind to a place to predict", () => {
    expect(UI_OF).toEqual({
      value: "value",
      direction: "direction",
      order: "order",
      choice_free: "choice",
      span_ref: "span",
      shape: "sketch",
      form: "chat",
      stance: "chat",
    });
  });

  it("is absent without a question or with an unknown kind", () => {
    expect(affordanceOf({})).toBeUndefined();
    expect(affordanceOf(spec({ kind: "guess" }))).toBeUndefined();
  });

  it("gives value a range, step, start and unit", () => {
    expect(affordanceOf(spec({ kind: "value", unit: "cm" }))).toEqual({
      kind: "value",
      ui: "value",
      unit: "cm",
      range: [0, 10],
      step: 0.5,
      init: 5,
    });
    expect(affordanceOf(spec({ kind: "value", range: [1, 3], step: 1, init: 1 }))).toMatchObject({
      range: [1, 3],
      step: 1,
      init: 1,
    });
    expect(affordanceOf(spec({ kind: "value", range: [3, 1] }))?.range).toEqual([0, 10]);
  });
});

describe("prediction affordance options", () => {
  it("orders the probe's data list when no options are given", () => {
    const s = {
      model: { data: { events: [{ id: "a", label: "A" }, "B"] } },
      ...spec({ kind: "order" }, { probe: { order: "events" } }),
    };
    expect(affordanceOf(s)?.options).toEqual([
      { id: "a", label: "A" },
      { id: "B", label: "B" },
    ]);
  });

  it("offers choice options and tappable targets", () => {
    const a = affordanceOf(
      spec({ kind: "choice_free", options: [{ key: "x", text: "Equis" }], targets: ["n1", "n2"] }),
    );
    expect(a).toMatchObject({
      ui: "choice",
      options: [{ id: "x", label: "Equis" }],
      targets: ["n1", "n2"],
    });
  });

  it("sends form and stance to the chat", () => {
    expect(onFigure(affordanceOf(spec({ kind: "stance" })))).toBe(false);
    expect(onFigure(affordanceOf(spec({ kind: "shape" })))).toBe(true);
    expect(onFigure(undefined)).toBe(false);
  });

  it("reads options from mixed lists", () => {
    expect(optionsOf([1, null, { title: "T" }])).toEqual([
      { id: "1", label: "1" },
      { id: "2", label: "T" },
    ]);
    expect(optionsOf("x")).toEqual([]);
  });
});
