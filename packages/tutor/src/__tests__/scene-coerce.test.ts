import type { SceneSpec } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { coercePrimitiveProps, coerceValue } from "../scene/coerce.js";
import { salvageSpec } from "../scene/salvage.js";
import { functionSpec } from "../testing/index.js";

const NUMBER = { type: "number" } as const;
const NUMBER_OR_PARAM = { type: ["integer", "string"] } as const;
const TEXT = { type: "string" } as const;
const INTERVAL = {
  type: "array",
  items: { type: ["number", "string"] },
  minItems: 2,
  maxItems: 2,
} as const;

/** The verified figure with its area primitive's props replaced. */
const withArea = (props: Record<string, unknown>): SceneSpec => {
  const spec = functionSpec();
  const primitives = spec.primitives.map((p) => (p.type === "area" ? { ...p, ...props } : p));
  return { ...spec, primitives };
};

const areaOf = (spec: SceneSpec): Record<string, unknown> =>
  spec.primitives.find((p) => p.type === "area") as Record<string, unknown>;

describe("coerceValue turns numeric text into numbers only where a number is declared", () => {
  it("converts decimal, exponent and padded numeric strings in a number prop", () => {
    expect(coerceValue("2", NUMBER)).toBe(2);
    expect(coerceValue("-0.5", NUMBER)).toBe(-0.5);
    expect(coerceValue("1e-3", NUMBER)).toBe(0.001);
    expect(coerceValue(" 4 ", NUMBER_OR_PARAM)).toBe(4);
  });

  it("leaves $param references, words and non-finite text as strings", () => {
    expect(coerceValue("$n", NUMBER_OR_PARAM)).toBe("$n");
    expect(coerceValue("four", NUMBER)).toBe("four");
    expect(coerceValue("Infinity", NUMBER)).toBe("Infinity");
    expect(coerceValue("1e400", NUMBER)).toBe("1e400");
  });

  it("never coerces a prop whose declared type has no number in it", () => {
    expect(coerceValue("3", TEXT)).toBe("3");
    expect(coerceValue("2", { type: "string", enum: ["2", "3"] })).toBe("2");
  });

  it("coerces array items one by one, keeping $param endpoints", () => {
    expect(coerceValue(["0", "$b"], INTERVAL)).toEqual([0, "$b"]);
    expect(coerceValue(["0", "2"], INTERVAL)).toEqual([0, 2]);
  });

  it("coerces named object members by their declared shape", () => {
    const range = {
      type: "object",
      properties: { range: { type: "array", items: NUMBER }, label: TEXT },
    } as const;
    expect(coerceValue({ range: ["0", "4"], label: "3" }, range)).toEqual({
      range: [0, 4],
      label: "3",
    });
  });
});

describe("coercePrimitiveProps follows the catalog declaration of each primitive", () => {
  it("coerces the declared number props of an area", () => {
    expect(coercePrimitiveProps("area", { n: "4", interval: ["0", "$b"], method: "left" })).toEqual(
      {
        n: 4,
        interval: [0, "$b"],
        method: "left",
      },
    );
  });

  it("passes unknown types and undeclared keys through untouched", () => {
    expect(coercePrimitiveProps("no-such-type", { n: "4" })).toEqual({ n: "4" });
    expect(coercePrimitiveProps("area", { id: "3", under: "2" })).toEqual({ id: "3", under: "2" });
  });
});

describe("salvageSpec coerces numeric strings before verification", () => {
  it("turns a numeric-string count into a number and keeps a $param count", () => {
    expect(areaOf(salvageSpec(withArea({ n: "4" })))["n"]).toBe(4);
    expect(areaOf(salvageSpec(withArea({ n: "$n" })))["n"]).toBe("$n");
  });

  it("accepts an interval whose endpoint is a $param after salvage", () => {
    expect(areaOf(salvageSpec(withArea({ interval: ["0", "$b"] })))["interval"]).toEqual([0, "$b"]);
  });

  it("leaves a figure without numeric strings unchanged", () => {
    expect(salvageSpec(functionSpec())).toEqual(functionSpec());
  });
});
