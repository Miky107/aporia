import { describe, expect, it } from "vitest";
import { binary, call, cond, ident, interval, num, param, unary } from "./ast.js";
import { parse, parseOrThrow } from "./parser.js";

describe("parse", () => {
  it("respects precedence and left associativity", () => {
    expect(parseOrThrow("1 + 2 * 3 - 4")).toEqual(
      binary("-", binary("+", num(1), binary("*", num(2), num(3))), num(4)),
    );
  });

  it("makes ^ right associative and tighter than unary minus", () => {
    expect(parseOrThrow("-2^3^2")).toEqual(unary("-", binary("^", num(2), binary("^", num(3), num(2)))));
  });

  it("allows a unary minus in an exponent", () => {
    expect(parseOrThrow("2^-1")).toEqual(binary("^", num(2), unary("-", num(1))));
  });

  it("parses unit literals, params and identifiers", () => {
    expect(parseOrThrow("3 'm/s' * $k + x")).toEqual(
      binary("+", binary("*", num(3, "m/s"), param("k")), ident("x")),
    );
  });

  it("parses calls, if and intervals", () => {
    expect(parseOrThrow("max(1, x)")).toEqual(call("max", [num(1), ident("x")]));
    expect(parseOrThrow("if(x < 1, 2, 3)")).toEqual(cond(binary("<", ident("x"), num(1)), num(2), num(3)));
    expect(parseOrThrow("[0, 2]")).toEqual(interval(num(0), num(2)));
    expect(parseOrThrow("f()")).toEqual(call("f", []));
  });

  it("parses comparisons at the lowest precedence", () => {
    expect(parseOrThrow("1 + 1 == 2")).toEqual(binary("==", binary("+", num(1), num(1)), num(2)));
  });

  it.each(["", "1 +", "(1", "1 2", ")", "f(1,", "[1]", "1 ' m'"])("rejects %j with a syntax error", (src) => {
    const r = parse(src);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("syntax");
  });

  it("rejects if with the wrong number of arguments as arity", () => {
    const r = parse("if(1, 2)");
    expect(!r.ok && r.error.code).toBe("arity");
  });

  it("limits nesting depth but not flat chains", () => {
    const flat = Array.from({ length: 100 }, () => "1").join("+");
    expect(parse(flat).ok).toBe(true);
    const deep = "(".repeat(40) + "1" + ")".repeat(40);
    const r = parse(deep);
    expect(!r.ok && r.error.code).toBe("max_depth");
    const rightDeep = Array.from({ length: 30 }, () => "1").join("^");
    expect(parse(rightDeep).ok).toBe(false);
  });
});
