import type { BinaryOp, Node } from "./ast.js";

/** Binding powers; keep in sync with parser.ts. */
const BINARY_PREC: Readonly<Record<BinaryOp, number>> = {
  "||": 2,
  "&&": 3,
  "<": 4,
  "<=": 4,
  ">": 4,
  ">=": 4,
  "==": 4,
  "!=": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  "%": 6,
  "^": 8,
};
const UNARY_PREC = 7;
const ATOM_PREC = 9;

const wrap = (text: string, prec: number, required: number): string =>
  prec < required ? `(${text})` : text;

type Printed = { readonly text: string; readonly prec: number };

function printBinary(op: BinaryOp, left: Node, right: Node): Printed {
  const prec = BINARY_PREC[op];
  const rightAssoc = op === "^";
  const l = print(left);
  const r = print(right);
  const lText = wrap(l.text, l.prec, rightAssoc ? prec + 1 : prec);
  // The right operand of `^` is a `unary`, so it may be unary-level without parentheses.
  const rText = wrap(r.text, r.prec, rightAssoc ? UNARY_PREC : prec + 1);
  return { text: `${lText} ${op} ${rText}`, prec };
}

function print(node: Node): Printed {
  switch (node.kind) {
    case "num":
      return {
        text: node.unit === undefined ? String(node.value) : `${String(node.value)} '${node.unit}'`,
        prec: ATOM_PREC,
      };
    case "ident":
      return { text: node.name, prec: ATOM_PREC };
    case "param":
      return { text: `$${node.name}`, prec: ATOM_PREC };
    case "unary": {
      const o = print(node.operand);
      return { text: `${node.op}${wrap(o.text, o.prec, UNARY_PREC)}`, prec: UNARY_PREC };
    }
    case "binary":
      return printBinary(node.op, node.left, node.right);
    case "call":
      return {
        text: `${node.name}(${node.args.map((a) => print(a).text).join(", ")})`,
        prec: ATOM_PREC,
      };
    case "cond":
      return {
        text: `if(${[node.test, node.then, node.otherwise].map((a) => print(a).text).join(", ")})`,
        prec: ATOM_PREC,
      };
    case "interval":
      return { text: `[${print(node.lo).text}, ${print(node.hi).text}]`, prec: ATOM_PREC };
  }
}

/** Canonical source for an AST; `parse(print(ast))` yields an equal AST. */
export function printExpression(node: Node): string {
  return print(node).text;
}
