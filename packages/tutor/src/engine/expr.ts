/** Tiny compiler for the policy/filter condition language (SPEC-05 §4): `||`, `&&`, `!`, comparisons, literals, dotted paths. */
export type Scope = Readonly<Record<string, unknown>>;
export type Predicate = (scope: Scope) => boolean;
type Value = (scope: Scope) => unknown;

type Token = { readonly t: "num" | "str" | "id" | "op"; readonly v: string };

const OPS = ["||", "&&", "==", "!=", "<=", ">=", "<", ">", "!", "(", ")"] as const;
const isDigit = (c: string): boolean => c >= "0" && c <= "9";
const isIdChar = (c: string): boolean => /[A-Za-z0-9_.]/.test(c);

function readWhile(src: string, from: number, test: (c: string) => boolean): number {
  let i = from;
  while (i < src.length && test(src.charAt(i))) i += 1;
  return i;
}

function nextToken(src: string, i: number): { token: Token; end: number } {
  const c = src.charAt(i);
  if (c === "'") {
    const close = src.indexOf("'", i + 1);
    if (close < 0) throw new Error(`unterminated string in "${src}"`);
    return { token: { t: "str", v: src.slice(i + 1, close) }, end: close + 1 };
  }
  const op = OPS.find((o) => src.startsWith(o, i));
  if (op) return { token: { t: "op", v: op }, end: i + op.length };
  if (isDigit(c)) {
    const end = readWhile(src, i, (x) => isDigit(x) || x === ".");
    return { token: { t: "num", v: src.slice(i, end) }, end };
  }
  if (isIdChar(c)) {
    const end = readWhile(src, i, isIdChar);
    return { token: { t: "id", v: src.slice(i, end) }, end };
  }
  throw new Error(`unexpected "${c}" in "${src}"`);
}

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    if (src.charAt(i) === " ") {
      i += 1;
      continue;
    }
    const { token, end } = nextToken(src, i);
    out.push(token);
    i = end;
  }
  return out;
}

const pathOf = (path: string): Value => {
  const keys = path.split(".");
  return (scope) => keys.reduce<unknown>((acc, k) => (acc !== null && typeof acc === "object" ? (acc as Scope)[k] : undefined), scope);
};

const COMPARE: Readonly<Record<string, (a: unknown, b: unknown) => boolean>> = {
  "==": (a, b) => a === b,
  "!=": (a, b) => a !== b,
  "<": (a, b) => typeof a === "number" && typeof b === "number" && a < b,
  "<=": (a, b) => typeof a === "number" && typeof b === "number" && a <= b,
  ">": (a, b) => typeof a === "number" && typeof b === "number" && a > b,
  ">=": (a, b) => typeof a === "number" && typeof b === "number" && a >= b,
};

class Parser {
  private pos = 0;
  constructor(private readonly tokens: readonly Token[]) {}

  parse(): Value {
    const v = this.or();
    if (this.pos < this.tokens.length) throw new Error(`trailing token "${this.tokens[this.pos]?.v ?? ""}"`);
    return v;
  }

  private peekOp(op: string): boolean {
    const t = this.tokens[this.pos];
    return t?.t === "op" && t.v === op;
  }

  private or(): Value {
    let left = this.and();
    while (this.peekOp("||")) {
      this.pos += 1;
      const l = left;
      const r = this.and();
      left = (s) => Boolean(l(s)) || Boolean(r(s));
    }
    return left;
  }

  private and(): Value {
    let left = this.unary();
    while (this.peekOp("&&")) {
      this.pos += 1;
      const l = left;
      const r = this.unary();
      left = (s) => Boolean(l(s)) && Boolean(r(s));
    }
    return left;
  }

  private unary(): Value {
    if (this.peekOp("!")) {
      this.pos += 1;
      const inner = this.unary();
      return (s) => !inner(s);
    }
    const left = this.atom();
    const t = this.tokens[this.pos];
    const cmp = t?.t === "op" ? COMPARE[t.v] : undefined;
    if (!cmp) return left;
    this.pos += 1;
    const right = this.atom();
    return (s) => cmp(left(s), right(s));
  }

  private atom(): Value {
    const t = this.tokens[this.pos];
    this.pos += 1;
    if (!t) throw new Error("unexpected end of expression");
    if (t.t === "num") return () => Number(t.v);
    if (t.t === "str") return () => t.v;
    if (t.t === "id") return LITERALS[t.v] ?? pathOf(t.v);
    if (t.v === "(") {
      const inner = this.or();
      if (!this.peekOp(")")) throw new Error("missing )");
      this.pos += 1;
      return inner;
    }
    throw new Error(`unexpected "${t.v}"`);
  }
}

const LITERALS: Readonly<Record<string, Value>> = { true: () => true, false: () => false, null: () => null };

export function compileExpression(src: string): Predicate {
  const value = new Parser(tokenize(src)).parse();
  return (scope) => Boolean(value(scope));
}
