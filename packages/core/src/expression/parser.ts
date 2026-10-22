import type { BinaryOp, Node } from "./ast.js";
import { binary, call, cond, depthOf, ident, interval, num, param, unary } from "./ast.js";
import { attempt, ExprError, type Result } from "./errors.js";
import { MAX_DEPTH } from "./limits.js";
import { tokenize, type Token } from "./tokenizer.js";

/**
 * Binding powers (higher binds tighter). The ternary `a ? b : c` sits below all of them (right associative);
 * unary sits between `*` and `^`.
 */
const BINARY_BP: Readonly<Record<string, { bp: number; right?: boolean }>> = {
  "||": { bp: 2 },
  "&&": { bp: 3 },
  "<": { bp: 4 },
  "<=": { bp: 4 },
  ">": { bp: 4 },
  ">=": { bp: 4 },
  "==": { bp: 4 },
  "!=": { bp: 4 },
  "+": { bp: 5 },
  "-": { bp: 5 },
  "*": { bp: 6 },
  "/": { bp: 6 },
  "%": { bp: 6 },
  "^": { bp: 8, right: true },
};
const UNARY_BP = 7;
const TERNARY_BP = 1;

class Parser {
  private index = 0;
  private nesting = 0;

  constructor(private readonly tokens: readonly Token[]) {}

  parseAll(): Node {
    const node = this.expression(0);
    const tail = this.peek();
    if (tail.kind !== "end") throw this.unexpected(tail);
    return node;
  }

  private peek(): Token {
    return this.tokens[this.index] as Token;
  }

  private next(): Token {
    const token = this.peek();
    if (token.kind !== "end") this.index += 1;
    return token;
  }

  private isOp(text: string): boolean {
    const t = this.peek();
    return t.kind === "op" && t.text === text;
  }

  private expect(text: string): void {
    if (!this.isOp(text)) throw this.unexpected(this.peek(), text);
    this.next();
  }

  private unexpected(token: Token, wanted?: string): ExprError {
    const found = token.kind === "end" ? "end of input" : `'${token.text}'`;
    const hint = wanted === undefined ? "" : `, expected '${wanted}'`;
    return new ExprError("syntax", `unexpected ${found}${hint}`, token.pos);
  }

  expression(minBp: number): Node {
    this.nesting += 1;
    if (this.nesting > MAX_DEPTH)
      throw new ExprError("max_depth", `nesting deeper than ${String(MAX_DEPTH)}`, this.peek().pos);
    let left = this.prefix();
    for (;;) {
      const t = this.peek();
      if (t.kind === "op" && t.text === "?" && minBp <= TERNARY_BP) {
        left = this.ternary(left);
        continue;
      }
      const info = t.kind === "op" ? BINARY_BP[t.text] : undefined;
      if (!info || info.bp < minBp) break;
      this.next();
      const right = this.expression(info.right ? info.bp : info.bp + 1);
      left = binary(t.text as BinaryOp, left, right);
    }
    this.nesting -= 1;
    return left;
  }

  /** `test ? then : otherwise`, right associative: `a ? b : c ? d : e` nests in the else branch. */
  private ternary(test: Node): Node {
    this.next();
    const then = this.expression(0);
    this.expect(":");
    return cond(test, then, this.expression(TERNARY_BP));
  }

  private prefix(): Node {
    const t = this.next();
    if (t.kind === "num") return this.numberWithUnit(t);
    if (t.kind === "param") return param(t.text);
    if (t.kind === "ident") return this.identOrCall(t);
    if (t.kind === "op") return this.operatorPrefix(t);
    throw this.unexpected(t);
  }

  private numberWithUnit(t: Token): Node {
    const value = Number(t.text);
    const unit = this.peek();
    if (unit.kind !== "unit") return num(value);
    this.next();
    return num(value, unit.text);
  }

  private operatorPrefix(t: Token): Node {
    if (t.text === "-" || t.text === "+") return unary(t.text, this.expression(UNARY_BP));
    if (t.text === "(") {
      const inner = this.expression(0);
      this.expect(")");
      return inner;
    }
    if (t.text === "[") {
      const lo = this.expression(0);
      this.expect(",");
      const hi = this.expression(0);
      this.expect("]");
      return interval(lo, hi);
    }
    throw this.unexpected(t);
  }

  private identOrCall(t: Token): Node {
    if (!this.isOp("(")) return ident(t.text);
    this.next();
    const args = this.argumentList();
    if (t.text !== "if") return call(t.text, args);
    const [test, then, otherwise] = args;
    if (args.length !== 3 || !test || !then || !otherwise) {
      throw new ExprError("arity", "if expects 3 arguments", t.pos);
    }
    return cond(test, then, otherwise);
  }

  private argumentList(): Node[] {
    const args: Node[] = [];
    if (this.isOp(")")) {
      this.next();
      return args;
    }
    for (;;) {
      args.push(this.expression(0));
      if (this.isOp(",")) this.next();
      else break;
    }
    this.expect(")");
    return args;
  }
}

/** Parses source to an AST; throws ExprError(syntax | max_depth | arity). */
export function parseOrThrow(source: string): Node {
  const node = new Parser(tokenize(source)).parseAll();
  if (depthOf(node) > MAX_DEPTH)
    throw new ExprError("max_depth", `nesting deeper than ${String(MAX_DEPTH)}`);
  return node;
}

export function parse(source: string): Result<Node> {
  return attempt(() => parseOrThrow(source));
}
