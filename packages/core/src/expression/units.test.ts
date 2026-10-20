import { describe, expect, it } from "vitest";
import { compile } from "./compile.js";
import { inferDimension } from "./dimensions.js";
import { parseOrThrow } from "./parser.js";
import { BASE_UNITS, DIMENSIONLESS, dimEquals, parseUnit, type Dim } from "./units.js";

const dimOf = (u: string): Dim => parseUnit(u).dim;
const vec = (exp: Record<string, number>): Dim => BASE_UNITS.map((b) => exp[b] ?? 0);
const errorCode = (src: string): string | undefined => {
  const r = compile(src);
  return r.ok ? undefined : r.error.code;
};

describe("parseUnit", () => {
  it("parses base and derived units", () => {
    expect(dimOf("m/s")).toEqual(vec({ m: 1, s: -1 }));
    expect(dimOf("N")).toEqual(vec({ kg: 1, m: 1, s: -2 }));
    expect(dimOf("J")).toEqual(vec({ kg: 1, m: 2, s: -2 }));
    expect(dimOf("W")).toEqual(vec({ kg: 1, m: 2, s: -3 }));
    expect(dimOf("Hz")).toEqual(vec({ s: -1 }));
    expect(dimOf("m^2")).toEqual(vec({ m: 2 }));
    expect(dimOf("kg·m/s^2")).toEqual(dimOf("N"));
    expect(dimOf("%")).toEqual(DIMENSIONLESS);
    expect(dimOf("deg")).toEqual(vec({ rad: 1 }));
  });

  it("carries scale factors", () => {
    expect(parseUnit("deg").scale).toBeCloseTo(Math.PI / 180, 15);
    expect(parseUnit("%").scale).toBe(0.01);
  });

  it("rejects unknown units", () => {
    expect(() => parseUnit("furlong")).toThrow(/unknown unit/);
    expect(() => parseUnit("m^x")).toThrow(/malformed/);
  });
});

describe("dimensional analysis", () => {
  it("combines dimensions in products and quotients", () => {
    const d = inferDimension(parseOrThrow("3 'm' / 2 's' * 4 's'"));
    expect(dimEquals(d, dimOf("m"))).toBe(true);
    expect(dimEquals(inferDimension(parseOrThrow("2 'm' ^ 2")), dimOf("m^2"))).toBe(true);
    expect(dimEquals(inferDimension(parseOrThrow("2 'kg' * 3 'm/s^2'")), dimOf("N"))).toBe(true);
  });

  it.each(["1 'm' + 1 's'", "1 'm' < 1 's'", "1 'm' + 2", "if(1, 1 'm', 1 's')", "1 'm' % 1 's'", "min(1 'm', 1 's')"])(
    "rejects %s as unit_mismatch",
    (src) => { expect(errorCode(src)).toBe("unit_mismatch"); },
  );

  it("accepts compatible additions and comparisons", () => {
    expect(errorCode("1 'm' + 2 'm'")).toBeUndefined();
    expect(errorCode("1 'N' < 2 'kg·m/s^2'")).toBeUndefined();
  });

  it("requires dimensionless arguments for exp/ln and angles or numbers for trig", () => {
    expect(errorCode("exp(1 'm')")).toBe("unit_mismatch");
    expect(errorCode("sin(90 'deg')")).toBeUndefined();
    expect(errorCode("sin(1 'm')")).toBe("unit_mismatch");
    expect(dimEquals(inferDimension(parseOrThrow("asin(0.5)")), dimOf("rad"))).toBe(true);
  });

  it("handles sqrt and exponent rules", () => {
    expect(dimEquals(inferDimension(parseOrThrow("sqrt(4 'm^2')")), dimOf("m"))).toBe(true);
    expect(errorCode("sqrt(4 'm')")).toBe("unit_mismatch");
    expect(errorCode("2 'm' ^ x")).toBe("unit_mismatch");
    expect(errorCode("2 ^ (1 'm')")).toBe("unit_mismatch");
    expect(dimEquals(inferDimension(parseOrThrow("2 's' ^ -1")), dimOf("Hz"))).toBe(true);
  });

  it("types integrals and derivatives", () => {
    expect(dimEquals(inferDimension(parseOrThrow("integral(3 'm/s', t, 0 's', 2 's')")), dimOf("m"))).toBe(true);
    expect(dimEquals(inferDimension(parseOrThrow("derivative(3 'm', t, 1 's')")), dimOf("m/s"))).toBe(true);
    expect(errorCode("integral(1, t, 0 's', 2 'm')")).toBe("unit_mismatch");
  });

  it("uses declared variable and param units", () => {
    const env = { vars: { x: dimOf("m") }, params: { v: dimOf("m/s") } };
    expect(dimEquals(inferDimension(parseOrThrow("$v * 2 's' + x"), env), dimOf("m"))).toBe(true);
    expect(() => inferDimension(parseOrThrow("$v + x"), env)).toThrow(/different units/);
  });

  it("reports unknown unit names as unknown_identifier", () => {
    expect(errorCode("1 'furlong'")).toBe("unknown_identifier");
  });
});
