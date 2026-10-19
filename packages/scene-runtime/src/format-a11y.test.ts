import { describe, expect, it } from "vitest";
import { fillDescribe, render } from "./a11y/template.js";
import { formatNumber } from "./format/number.js";

describe("formatNumber", () => {
  it("uses the Spanish decimal comma and caps precision", () => {
    expect(formatNumber(0.21875)).toBe("0,219");
    expect(formatNumber(0.21875, 1)).toBe("0,2");
  });
  it("reads non-finite values as words", () => {
    expect(formatNumber(Number.NaN)).not.toContain("NaN");
    expect(formatNumber(Number.POSITIVE_INFINITY)).not.toContain("Infinity");
  });
});

describe("fillDescribe", () => {
  const scope = { under: "f", interval: [0, 1], derived: { value: 0.5 }, rows: [1, 2, 3], on: true };
  it("fills paths, indexes, lengths and ternaries", () => {
    expect(fillDescribe("{under} entre {interval[0]} y {interval[1]}: {derived.value}", scope)).toBe("f entre 0 y 1: 0,5");
    expect(fillDescribe("{rows.length} filas", scope)).toBe("3 filas");
    expect(fillDescribe("{on ? 'sí' : 'no'}", scope)).toBe("sí");
  });
  it("renders missing values as a dash and points as (x, y)", () => {
    expect(fillDescribe("{nothing}", scope)).toBe("—");
    expect(render({ x: 1, y: 2 })).toBe("(1, 2)");
    expect(render([1, 2])).toBe("1, 2");
    expect(render(false)).toBe("no");
  });
});
