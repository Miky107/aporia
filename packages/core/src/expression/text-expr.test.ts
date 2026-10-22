import { describe, expect, it } from "vitest";
import { evalTextExpr, parseTextExpr, textBranches } from "./text-expr.js";

describe("parseTextExpr", () => {
  it("chains conditions and keeps literals", () => {
    const expr = parseTextExpr("$a > 1 ? 'high' : $a > 0 ? 'mid' : 'low'");
    expect(textBranches(expr)).toEqual(["high", "mid", "low"]);
    expect(evalTextExpr(expr, () => 0)).toBe("low");
  });

  it("accepts a parenthesized nested branch and logical conditions", () => {
    const expr = parseTextExpr("$s == 1 || $s == 4 ? 'accent' : ($s > 2 ? 'tension' : 'muted')");
    expect(expr.kind === "cond" && expr.test).toBe("$s == 1 || $s == 4");
    expect(textBranches(expr)).toEqual(["accent", "tension", "muted"]);
  });

  it("keeps a literal whose parentheses do not wrap the whole text", () => {
    expect(parseTextExpr("(a) and (b)")).toEqual({ kind: "literal", text: "(a) and (b)" });
  });
});
