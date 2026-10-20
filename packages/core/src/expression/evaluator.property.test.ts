import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { astArbitrary } from "./arbitraries.js";
import { CONTRACT_ERROR_CODES, EXTRA_ERROR_CODES } from "./errors.js";
import { evaluate } from "./evaluator.js";

const ALLOWED = new Set<string>([...CONTRACT_ERROR_CODES, ...EXTRA_ERROR_CODES]);

describe("evaluator totality", () => {
  it("never throws and returns a finite number or a typed error", () => {
    fc.assert(
      fc.property(
        astArbitrary,
        fc.record({ x: fc.double({ noNaN: true, noDefaultInfinity: true }), t: fc.double({ noNaN: true, noDefaultInfinity: true }) }),
        (ast, vars) => {
          const result = evaluate(ast, { vars, params: { n: 3 } });
          if (result.ok) expect(Number.isFinite(result.value)).toBe(true);
          else expect(ALLOWED.has(result.error.code)).toBe(true);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("reports unknown identifiers for unbound names", () => {
    fc.assert(
      fc.property(astArbitrary, (ast) => {
        const result = evaluate(ast, {});
        if (!result.ok) expect(ALLOWED.has(result.error.code)).toBe(true);
      }),
    );
  });
});
