import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { astArbitrary } from "./arbitraries.js";
import { parse, parseOrThrow } from "./parser.js";
import { printExpression } from "./printer.js";

describe("parse/print round trip", () => {
  it("parse(print(ast)) equals ast for any generated AST", () => {
    fc.assert(
      fc.property(astArbitrary, (ast) => {
        const parsed = parse(printExpression(ast));
        expect(parsed.ok).toBe(true);
        if (parsed.ok) expect(parsed.value).toEqual(ast);
      }),
      { numRuns: 500 },
    );
  });

  it("print is a fixed point after one parse", () => {
    fc.assert(
      fc.property(astArbitrary, (ast) => {
        const once = printExpression(ast);
        expect(printExpression(parseOrThrow(once))).toBe(once);
      }),
    );
  });

  it("parse never throws on arbitrary text", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (text) => {
        const result = parse(text);
        if (!result.ok) expect(["syntax", "max_depth", "arity"]).toContain(result.error.code);
      }),
      { numRuns: 500 },
    );
  });

  it("parse never throws on token soup", () => {
    const soup = fc.array(fc.constantFrom("1", "x", "$n", "+", "-", "*", "/", "^", "(", ")", ",", "[", "]", "<", "'m'", "sin", "if"), { maxLength: 30 });
    fc.assert(fc.property(soup, (parts) => { parse(parts.join(" ")); }), { numRuns: 500 });
  });
});
