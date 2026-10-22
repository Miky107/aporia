/** What a token is, which is all the colouring needs. Literals (true, null, None) are painted as numbers. */
export type TokenKind = "keyword" | "string" | "comment" | "number" | "tag" | "plain";

/** One sticky pattern tried at the current position; the first that matches wins. */
export interface Rule {
  readonly kind: TokenKind;
  readonly re: RegExp;
}

/**
 * A language: its patterns in priority order, the word pattern, and the words that are keywords or literals. Every
 * pattern consumes at least one character and backtracks at most over the token it is reading, so a scan is linear.
 */
export interface Grammar {
  readonly rules: readonly Rule[];
  readonly word: RegExp;
  readonly keywords: ReadonlySet<string>;
  readonly literals: ReadonlySet<string>;
  /** Keywords match in any case (SQL). */
  readonly caseless: boolean;
}

export const CODE_LANGS = [
  "plain",
  "javascript",
  "typescript",
  "python",
  "java",
  "c",
  "cpp",
  "csharp",
  "go",
  "rust",
  "sql",
  "bash",
  "json",
  "yaml",
  "html",
  "css",
  "mlir",
] as const;
export type CodeLang = (typeof CODE_LANGS)[number];

const rule = (kind: TokenKind, source: string): Rule => ({ kind, re: new RegExp(source, "y") });

const SLASH_LINE = rule("comment", String.raw`\/\/[^\n]*`);
const HASH_LINE = rule("comment", String.raw`#[^\n]*`);
const DASH_LINE = rule("comment", String.raw`--[^\n]*`);
const BLOCK = rule("comment", String.raw`\/\*[\s\S]*?(?:\*\/|$)`);
const MARKUP_COMMENT = rule("comment", String.raw`<!--[\s\S]*?(?:-->|$)`);
const DOUBLE = rule("string", String.raw`"(?:[^"\\\n]|\\.)*"?`);
const SINGLE = rule("string", String.raw`'(?:[^'\\\n]|\\.)*'?`);
const BACKTICK = rule("string", String.raw`\`(?:[^\`\\]|\\[\s\S])*\`?`);
const TRIPLE_DOUBLE = rule("string", String.raw`"""[\s\S]*?(?:"""|$)`);
const TRIPLE_SINGLE = rule("string", String.raw`'''[\s\S]*?(?:'''|$)`);
const NUMBER = rule(
  "number",
  String.raw`(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[A-Za-z%]*`,
);
const MARKUP_TAG = rule("tag", String.raw`<\/?[A-Za-z][\w:-]*`);
const AT_RULE = rule("keyword", String.raw`@[\w-]+`);
const HEX_COLOUR = rule("number", String.raw`#[\da-fA-F]{3,8}\b`);
const PROPERTY = rule("tag", String.raw`[A-Za-z-][\w-]*(?=:)`);
const KEY = rule("tag", String.raw`[A-Za-z_][\w.-]*(?=:(?:[ \t]|$))`);
const SHELL_VAR = rule("number", String.raw`\$(?:\{[^}\n]*\}?|[A-Za-z_]\w*|[0-9@#?*$!-])`);

/** MLIR: SSA values (`%x`), symbols (`@f`), types (`!t.x`, `i32`, `tensor`) and dotted op names (`linalg.matmul`). */
const MLIR_VALUE = rule("number", String.raw`[%^][\w.$#]+`);
const MLIR_SYMBOL = rule("string", String.raw`@[\w.$-]+`);
const MLIR_TYPE = rule(
  "tag",
  String.raw`(?:![\w.]+|\b(?:[iuf]\d+|bf16|index|tensor|memref|vector|none)\b)`,
);
const MLIR_OP = rule("keyword", String.raw`[A-Za-z_]\w*(?:\.\w+)+`);

const C_WORD = /[A-Za-z_$][\w$]*/y;
const DASH_WORD = /[A-Za-z_-][\w-]*/y;

const words = (list: string): ReadonlySet<string> =>
  new Set(list.split(" ").filter((w) => w !== ""));

const JS =
  "async await break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch this throw try typeof var void while with yield";
const TS = `${JS} abstract as declare enum implements interface keyof namespace private protected public readonly satisfies type`;
const C =
  "auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while";

interface Spec {
  readonly rules: readonly Rule[];
  readonly keywords?: string;
  readonly literals?: string;
  readonly word?: RegExp;
  readonly caseless?: boolean;
}

const C_RULES = [SLASH_LINE, BLOCK, DOUBLE, SINGLE, NUMBER];
const C_LITERALS = "true false null nullptr NULL";

const SPECS: Readonly<Record<CodeLang, Spec>> = {
  plain: { rules: [] },
  javascript: {
    rules: [SLASH_LINE, BLOCK, DOUBLE, SINGLE, BACKTICK, NUMBER],
    keywords: JS,
    literals: "true false null undefined NaN Infinity",
  },
  typescript: {
    rules: [SLASH_LINE, BLOCK, DOUBLE, SINGLE, BACKTICK, NUMBER],
    keywords: TS,
    literals: "true false null undefined NaN Infinity",
  },
  python: {
    rules: [HASH_LINE, TRIPLE_DOUBLE, TRIPLE_SINGLE, DOUBLE, SINGLE, NUMBER],
    keywords:
      "and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return try while with yield",
    literals: "True False None",
  },
  java: {
    rules: C_RULES,
    keywords:
      "abstract boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long new package private protected public record return short static super switch this throw throws try var void volatile while",
    literals: C_LITERALS,
  },
  c: { rules: C_RULES, keywords: C, literals: C_LITERALS },
  cpp: {
    rules: C_RULES,
    keywords: `${C} bool catch class constexpr delete explicit friend namespace new noexcept operator override private protected public template this throw try typename using virtual`,
    literals: C_LITERALS,
  },
  csharp: {
    rules: C_RULES,
    keywords:
      "abstract as async await base bool break case catch class const continue decimal default delegate do double else enum event explicit extern finally fixed float for foreach if implicit in int interface internal is lock long namespace new object out override params private protected public readonly ref return sealed short static string struct switch this throw try typeof uint ulong using var virtual void while",
    literals: C_LITERALS,
  },
  go: {
    rules: [SLASH_LINE, BLOCK, DOUBLE, SINGLE, BACKTICK, NUMBER],
    keywords:
      "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var",
    literals: "true false nil iota",
  },
  rust: {
    rules: C_RULES,
    keywords:
      "as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while",
    literals: "true false None Some Ok Err",
  },
  sql: {
    rules: [DASH_LINE, BLOCK, SINGLE, DOUBLE, NUMBER],
    keywords:
      "select from where and or not insert into values update set delete create table drop alter join inner left right outer full on group by order having limit offset as distinct union all in is like between case when then else end primary key foreign references index view with exists count sum avg min max",
    literals: "null true false",
    caseless: true,
  },
  bash: {
    rules: [HASH_LINE, DOUBLE, SINGLE, SHELL_VAR, NUMBER],
    keywords:
      "if then else elif fi for while until do done case esac function in return export local readonly echo exit",
    word: DASH_WORD,
  },
  json: { rules: [DOUBLE, NUMBER], literals: "true false null" },
  yaml: {
    rules: [HASH_LINE, KEY, DOUBLE, SINGLE, NUMBER],
    literals: "true false null yes no",
    word: DASH_WORD,
  },
  html: { rules: [MARKUP_COMMENT, MARKUP_TAG, DOUBLE, SINGLE], word: DASH_WORD },
  css: { rules: [BLOCK, AT_RULE, HEX_COLOUR, DOUBLE, SINGLE, PROPERTY, NUMBER], word: DASH_WORD },
  mlir: {
    rules: [SLASH_LINE, DOUBLE, MLIR_VALUE, MLIR_SYMBOL, MLIR_OP, MLIR_TYPE, NUMBER],
    keywords: "func module return yield attributes to into ins outs",
    literals: "true false unit",
  },
};

const build = (spec: Spec): Grammar => ({
  rules: spec.rules,
  word: spec.word ?? C_WORD,
  keywords: words(spec.keywords ?? ""),
  literals: words(spec.literals ?? ""),
  caseless: spec.caseless ?? false,
});

const GRAMMARS: ReadonlyMap<string, Grammar> = new Map(
  CODE_LANGS.map((lang) => [lang, build(SPECS[lang])]),
);
const PLAIN = build(SPECS.plain);

/** O(1) The grammar of a language of the schema enum; anything else reads as plain text. */
export const grammarOf = (lang: string): Grammar => GRAMMARS.get(lang) ?? PLAIN;
