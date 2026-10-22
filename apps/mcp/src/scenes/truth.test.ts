import { describe, expect, it } from "vitest";
import { MESSAGES } from "../shared/messages.js";
import {
  decimalsOf,
  describeSpec,
  formatReading,
  questionOf,
  readoutsOf,
  truthOf,
  withCatalogFallback,
  withheldSpec,
} from "./truth.js";
import { SLIDER_SUM } from "./fixture.js";

describe("questionOf", () => {
  it("returns the open question and its expected answer kind", () => {
    expect(questionOf(SLIDER_SUM)).toEqual({
      text: "If you double the number of rectangles, what happens to the sum?",
      expects: "direction",
    });
  });

  it("returns no question for a scene without one, or with a blank text", () => {
    expect(questionOf({ primitives: [] })).toBeUndefined();
    expect(questionOf({ question: { text: "   " } })).toBeUndefined();
  });

  it("keeps the question but drops an unknown expectation kind", () => {
    expect(questionOf({ question: { text: "What happens?", expects: { kind: "guess" } } })).toEqual(
      { text: "What happens?" },
    );
  });
});

describe("readoutsOf and truthOf", () => {
  it("computes the readouts at the initial parameters with provenance computed", () => {
    const [readout] = readoutsOf(SLIDER_SUM);
    expect(readout).toMatchObject({ key: "sum", label: "left sum", provenance: "computed" });
    expect(readout?.value).toBe("2.828");
  });

  it("writes the readings in the project's locale", () => {
    expect(readoutsOf(SLIDER_SUM, {}, { locale: "de" })[0]?.value).toBe("2,828");
  });

  it("reports the direction a probe moves the readout, and the readings before and after", () => {
    const truth = truthOf(SLIDER_SUM);
    expect(truth.probe).toMatchObject({
      readout: "sum",
      param: "n",
      from: 2,
      to: 4,
      direction: "up",
      before: "2.828",
      after: "4.146",
    });
    expect(Number(truth.probe?.after)).toBeGreaterThan(Number(truth.probe?.before));
  });

  it("orders the events of a timeline by their order key", () => {
    const timeline = {
      ...SLIDER_SUM,
      model: {
        ...SLIDER_SUM.model,
        data: {
          events: [
            { id: "b", order: 2 },
            { id: "a", order: 1 },
          ],
        },
      },
    };
    expect(truthOf(timeline).order).toEqual(["a", "b"]);
  });
});

describe("formatReading", () => {
  it("keeps every integer digit and rounds the rest to four significant digits", () => {
    expect(formatReading(12345.67, "en")).toBe("12346");
    expect(formatReading(2.82843, "en")).toBe("2.828");
    expect(formatReading(0.0123456, "en")).toBe("0.01235");
    expect(formatReading(0.1 + 0.2, "en")).toBe("0.3");
    expect(formatReading(-2.82843, "en")).toBe("-2.828");
  });

  it("leaves integers as they are, without grouping separators", () => {
    expect(formatReading(12345, "en")).toBe("12345");
    expect(formatReading(1234567.891, "en")).toBe("1234568");
    expect(formatReading(0, "en")).toBe("0");
  });

  it("writes the decimal separator of the locale", () => {
    expect(formatReading(2.82843, "de")).toBe("2,828");
  });

  it("returns text and booleans as they are, and names a non-finite number", () => {
    expect(formatReading("on", "en")).toBe("on");
    expect(formatReading(true, "en")).toBe(true);
    expect(formatReading(Number.NaN, "en")).toBe("NaN");
    expect(formatReading(Number.POSITIVE_INFINITY, "en")).toBe("Infinity");
  });

  it("keeps the decimals within zero to six, whatever the magnitude", () => {
    expect(decimalsOf(12345.67)).toBe(0);
    expect(decimalsOf(2.82843)).toBe(3);
    expect(decimalsOf(0.0123456)).toBe(5);
    expect(decimalsOf(1e-9)).toBe(6);
    expect(decimalsOf(0)).toBe(6);
  });
});

/** The primitives of a spec as withheldSpec leaves them before the reveal. */
const withheldPrimitives = (spec: unknown): Record<string, unknown>[] =>
  (withheldSpec(spec) as { primitives: Record<string, unknown>[] }).primitives;

describe("withheldSpec", () => {
  it("keeps the frame, the plotted model and the area visible before the reveal, and withholds the readout", () => {
    const shown = withheldPrimitives(SLIDER_SUM);
    expect(shown.map((p) => p["type"])).toEqual(["axes", "curve", "area", "label-readout"]);
    expect(shown.slice(0, 3).every((p) => p["revealAfter"] === undefined)).toBe(true);
    expect(shown[3]).toMatchObject({ type: "label-readout", revealAfter: "prediction" });
  });

  it("withholds the answer-carrying primitives that have no reveal of their own, and leaves the area as the stage", () => {
    const spec = {
      primitives: [
        { type: "callouts", id: "c" },
        { type: "prediction-overlay", id: "p" },
        { type: "table", id: "t" },
        { type: "area", id: "a" },
        { type: "label-readout", id: "late", revealAfter: "answer" },
        { type: "highlight", id: "h" },
      ],
    };
    const [callouts, overlay, table, area, late, highlight] = withheldPrimitives(spec);
    expect(callouts).toMatchObject({ revealAfter: "prediction" });
    expect(overlay).toMatchObject({ revealAfter: "prediction" });
    expect(table).toMatchObject({ revealAfter: "prediction" });
    expect(area?.["revealAfter"]).toBeUndefined();
    expect(late).toMatchObject({ revealAfter: "answer" });
    expect(highlight?.["revealAfter"]).toBeUndefined();
  });

  it("does not change the spec it is given", () => {
    const copy = structuredClone(SLIDER_SUM);
    withheldSpec(SLIDER_SUM);
    expect(SLIDER_SUM).toEqual(copy);
  });
});

/** The area's sentence with its value masked: the rectangles are the stage, the sum is the answer. */
const AREA_MASKED = /rectangles, value \?/;

describe("describeSpec", () => {
  it("withholds the readout and masks the area's value before the reveal, and describes the stage", () => {
    const before = describeSpec(SLIDER_SUM, false);
    const after = describeSpec(SLIDER_SUM, true);
    expect(before).not.toContain("2.82");
    expect(before).toContain("Axes x from 0 to 4");
    expect(before).toMatch(AREA_MASKED);
    expect(after).toContain("2.828");
    expect(after.length).toBeGreaterThanOrEqual(before.length);
  });

  it("keeps every number of the truth out of the description before the reveal", () => {
    const truth = truthOf(SLIDER_SUM);
    const numbers = [
      ...truth.readouts.map((r) => String(r.value)),
      truth.probe?.before,
      truth.probe?.after,
    ].filter((n): n is string | boolean => n !== undefined);
    expect(numbers.map(String)).toEqual(["2.828", "2.828", "4.146"]);
    const before = describeSpec(SLIDER_SUM, false);
    for (const number of numbers) expect(before).not.toContain(String(number));
  });
});

describe("withCatalogFallback", () => {
  it("leaves a description that says words as it is", () => {
    expect(withCatalogFallback("Axes x from 0 to 4.", SLIDER_SUM)).toBe("Axes x from 0 to 4.");
  });

  it("states the open question in a catalog sentence when the description is only punctuation", () => {
    expect(withCatalogFallback(".", SLIDER_SUM)).toBe(`Open question: ${SLIDER_SUM.question.text}`);
  });

  it("uses the project's translation of the catalog sentence when it has one", () => {
    const messages = { "widget.describe.question": "Question to predict: {question}" };
    expect(withCatalogFallback("", SLIDER_SUM, { locale: "en", messages })).toBe(
      `Question to predict: ${SLIDER_SUM.question.text}`,
    );
  });

  it("describes a figure with no question by the figure sentence", () => {
    expect(withCatalogFallback(".", { primitives: [] })).toBe(MESSAGES["widget.describe.figure"]);
  });
});
