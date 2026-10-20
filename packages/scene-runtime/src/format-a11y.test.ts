import { describe, expect, it } from "vitest";
import { fillDescribe, render } from "./a11y/template.js";
import { formatNumber } from "./format/number.js";

describe("formatNumber", () => {
  it("uses the language's decimal separator and caps precision", () => {
    expect(formatNumber(0.21875, "en")).toBe("0.219");
    expect(formatNumber(0.21875, "en", 1)).toBe("0.2");
    expect(formatNumber(0.21875, "es")).toBe("0,219");
    expect(formatNumber(0.21875, "es", 1)).toBe("0,2");
  });
  it("reads non-finite values as words in the language", () => {
    expect(formatNumber(Number.NaN, "en")).toBe("undefined");
    expect(formatNumber(Number.POSITIVE_INFINITY, "en")).toBe("infinity");
    expect(formatNumber(Number.POSITIVE_INFINITY, "es")).toBe("infinito");
  });
});

describe("fillDescribe", () => {
  const scope = { under: "f", interval: [0, 1], derived: { value: 0.5 }, rows: [1, 2, 3], on: true };
  it("fills paths, indexes, lengths and ternaries", () => {
    expect(fillDescribe("{under} between {interval[0]} and {interval[1]}: {derived.value}", scope, "en")).toBe("f between 0 and 1: 0.5");
    expect(fillDescribe("{rows.length} rows", scope, "en")).toBe("3 rows");
    expect(fillDescribe("{on ? 'yes' : 'no'}", scope, "en")).toBe("yes");
    expect(fillDescribe("{on ? 'sí' : 'no'}", scope, "es")).toBe("sí");
    expect(fillDescribe("{derived.value}", scope, "es")).toBe("0,5");
  });
  it("renders missing values as a dash and points as (x, y)", () => {
    expect(fillDescribe("{nothing}", scope, "en")).toBe("—");
    expect(render({ x: 1, y: 2 }, "en")).toBe("(1, 2)");
    expect(render([1, 2], "en")).toBe("1, 2");
    expect(render(false, "en")).toBe("no");
    expect(render(false, "es")).toBe("no");
  });
});
