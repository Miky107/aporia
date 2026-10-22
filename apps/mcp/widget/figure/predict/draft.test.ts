import { describe, expect, it } from "vitest";
import { translator } from "../../shared/i18n.js";
import type { Affordance } from "./affordance.js";
import {
  choiceDraft,
  commitInput,
  committedMessage,
  describeSketch,
  directionDraft,
  orderDraft,
  sketchDraft,
  spanDraft,
  valueDraft,
} from "./draft.js";

const t = translator();
const a = (over: Partial<Affordance>): Affordance => ({ kind: "value", ui: "value", ...over });

describe("prediction draft labels", () => {
  it("labels values with their unit", () => {
    expect(valueDraft(a({ unit: "times" }), 2.004)).toEqual({
      kind: "value",
      value: 2.004,
      label: "2 times",
    });
    expect(valueDraft(a({}), 1.256).label).toBe("1.26");
  });

  it("labels directions through the translated catalog", () => {
    expect(directionDraft(a({ kind: "direction" }), "up", t).label).toBe("goes up");
    expect(
      directionDraft(a({ kind: "direction" }), "same", translator({ "widget.same": "[same]" }))
        .label,
    ).toBe("[same]");
  });

  it("labels orders and choices by their option labels", () => {
    const options = [
      { id: "a", label: "Alpha" },
      { id: "b", label: "Beta" },
    ];
    expect(orderDraft(a({ kind: "order", options }), ["b", "a"]).label).toBe("Beta → Alpha");
    expect(choiceDraft(a({ kind: "choice_free", options }), "a").label).toBe("Alpha");
    expect(choiceDraft(a({ kind: "choice_free" }), "acl", "Ligament").label).toBe("Ligament");
  });
});

describe("prediction draft shapes and commits", () => {
  it("needs at least one span and two sketch points", () => {
    expect(spanDraft(a({ kind: "span_ref" }), [], [])).toBeUndefined();
    expect(spanDraft(a({ kind: "span_ref" }), ["l3"], ["line 3"])?.label).toBe("line 3");
    expect(sketchDraft(a({ kind: "shape" }), [[0, 0]], t)).toBeUndefined();
  });

  it("describes a sketch as rises and falls (screen y down)", () => {
    expect(
      describeSketch(
        [
          [0, 1],
          [0.5, 0.2],
          [1, 0.9],
        ],
        t,
      ),
    ).toBe("goes up, goes down");
    expect(
      describeSketch(
        [
          [0, 0.5],
          [1, 0.5],
        ],
        t,
      ),
    ).toBe("stays the same");
    expect(
      sketchDraft(
        a({ kind: "shape" }),
        [
          [0, 1],
          [1, 0],
        ],
        t,
      )?.value,
    ).toEqual([
      [0, 1],
      [1, 0],
    ]);
  });

  it("builds the commit call and the first-person message", () => {
    const ref = { project: "p", figure: 3, version: 2 };
    const d = valueDraft(a({ unit: "×" }), 2);
    expect(commitInput(ref, d)).toEqual({
      ...ref,
      prediction: { kind: "value", value: 2, label: "2 ×" },
    });
    expect(committedMessage(ref, d, t)).toBe("I committed my prediction on Fig. 3: 2 ×");
  });
});
