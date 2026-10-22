import fc from "fast-check";
import { binary, call, cond, ident, num, param, unary, type BinaryOp, type Node } from "./ast.js";

const BINARY_OPS: readonly BinaryOp[] = [
  "+",
  "-",
  "*",
  "/",
  "%",
  "^",
  "<",
  "<=",
  ">",
  ">=",
  "==",
  "!=",
  "&&",
  "||",
];
const SCALARS: readonly (readonly [string, number])[] = [
  ["sin", 1],
  ["cos", 1],
  ["exp", 1],
  ["ln", 1],
  ["sqrt", 1],
  ["abs", 1],
  ["floor", 1],
  ["min", 2],
  ["max", 2],
  ["pow", 2],
  ["atan2", 2],
  ["clamp", 3],
  ["lerp", 3],
  ["normal_pdf", 3],
];

const leaf: fc.Arbitrary<Node> = fc.oneof(
  fc.double({ min: 0, max: 1e6, noNaN: true }).map((v) => num(v)),
  fc
    .tuple(fc.integer({ min: 0, max: 99 }), fc.constantFrom("m", "s", "m/s", "kg·m/s^2"))
    .map(([v, u]) => num(v, u)),
  fc.constantFrom("x", "t", "y").map(ident),
  fc.constantFrom("n", "k").map(param),
);

/** Valid-shape ASTs (arity respected), possibly dimensionally or numerically invalid. */
export const astArbitrary: fc.Arbitrary<Node> = fc.letrec<{ node: Node }>((tie) => ({
  node: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    leaf,
    fc
      .tuple(fc.constantFrom("-", "+"), tie("node"))
      .map(([op, n]) => unary(op === "-" ? "-" : "+", n)),
    fc
      .tuple(fc.constantFrom(...BINARY_OPS), tie("node"), tie("node"))
      .map(([op, l, r]) => binary(op, l, r)),
    fc
      .constantFrom(...SCALARS)
      .chain(([name, arity]) =>
        fc.array(tie("node"), { minLength: arity, maxLength: arity }).map((a) => call(name, a)),
      ),
    fc.tuple(tie("node"), tie("node"), tie("node")).map(([a, b, c]) => cond(a, b, c)),
  ),
})).node;
