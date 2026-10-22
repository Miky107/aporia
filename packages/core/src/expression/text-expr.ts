/**
 * Text expressions: a literal, or `<numeric condition> ? 'text' : <text expression>` (chained), as figures use for
 * states and tones (`"$flexion > 25 ? 'slack' : 'taut'"`). The condition is a plain scene expression; the branches
 * are quoted literals, so nothing but those literals can ever be shown.
 */
export type TextExpr =
  | { readonly kind: "literal"; readonly text: string }
  | {
      readonly kind: "cond";
      readonly test: string;
      readonly then: string;
      readonly otherwise: TextExpr;
    };

const MAX_BRANCHES = 8;
const COND = /^([^?']+?)\s*\?\s*'([^']*)'\s*:\s*([\s\S]+)$/;
const QUOTED = /^'([^']*)'$/;

/** O(length) A trimmed literal, unquoted when it is quoted. */
function literal(source: string): TextExpr {
  const trimmed = source.trim();
  return { kind: "literal", text: QUOTED.exec(trimmed)?.[1] ?? trimmed };
}

/** O(length) True when `(` at 0 closes at the very end, so `(a) + (b)` is not one group. */
function wrapsWhole(text: string): boolean {
  let open = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "(") open += 1;
    else if (text[i] === ")") open -= 1;
    if (open === 0) return i === text.length - 1;
  }
  return false;
}

/** O(length * groups) Drops parentheses that wrap the whole source: `('a' if …)` nests like the bare form. */
function unwrap(source: string): string {
  let text = source.trim();
  while (text.startsWith("(") && wrapsWhole(text)) text = text.slice(1, -1).trim();
  return text;
}

function parseAt(source: string, depth: number): TextExpr {
  const match = depth < MAX_BRANCHES ? COND.exec(unwrap(source)) : null;
  if (!match) return literal(source);
  const [, test = "", then = "", rest = ""] = match;
  return { kind: "cond", test: test.trim(), then, otherwise: parseAt(rest, depth + 1) };
}

/** O(length) Parses a text expression; anything without `? '…' :` is a literal. Never throws. */
export const parseTextExpr = (source: string): TextExpr => parseAt(source, 0);

/** O(branches) The conditions of a text expression, outermost first. */
export function textConditions(expr: TextExpr): string[] {
  return expr.kind === "literal" ? [] : [expr.test, ...textConditions(expr.otherwise)];
}

/** O(branches) Every text a text expression may produce. */
export function textBranches(expr: TextExpr): string[] {
  return expr.kind === "literal" ? [expr.text] : [expr.then, ...textBranches(expr.otherwise)];
}

/** O(branches * eval) Evaluates a text expression with a numeric evaluator for its conditions (non-zero is true). */
export function evalTextExpr(expr: TextExpr, evalNumber: (source: string) => number): string {
  if (expr.kind === "literal") return expr.text;
  return evalNumber(expr.test) !== 0 ? expr.then : evalTextExpr(expr.otherwise, evalNumber);
}
