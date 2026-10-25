import { expect, it } from "vitest";
import { freeVariables } from "./analysis.js";
import { parseOrThrow } from "./parser.js";
it("can include shadowable constants without treating bound variables as external inputs", () => {
  const ast = parseOrThrow("pi + sum(pi + a, pi, [0, 2])");
  expect(freeVariables(ast)).toEqual(["a"]);
  expect(freeVariables(ast, true)).toEqual(["a", "pi"]);
  expect(freeVariables(parseOrThrow("sum(pi + a, pi, [0, 2])"), true)).toEqual(["a"]);
});
