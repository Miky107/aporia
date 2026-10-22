import { describe, expect, it } from "vitest";
import type { Props } from "../../props/read.js";
import type { VNode } from "../../vdom/index.js";
import { contextFor, draw, outOfBounds } from "../text-structure.harness.js";
import { CODE_LANGS } from "./grammar.js";
import { highlight, type Token } from "./highlight.js";
import { code } from "./index.js";
import { codeBoxOf } from "./place.js";

const SEARCH = [
  "def search(xs, x):",
  "    lo, hi = 0, len(xs) - 1",
  "    while lo <= hi:",
  "        mid = (lo + hi) // 2",
  "        if xs[mid] < x:  # too small",
  "            lo = mid + 1",
  "        else:",
  "            hi = mid - 1",
  "    return lo",
].join("\n");

const block: Props = {
  type: "code",
  id: "bs",
  lang: "python",
  title: "search.py",
  text: SEARCH,
  spans: [
    { id: "middle", line: 4, from: 8, to: 28, label: "Midpoint" },
    { id: "loop", line: 3 },
  ],
  focus: [4],
  dim: [7, 8],
  selected: "middle",
};

/** The runs of a line as `kind:text` pairs, blanks dropped. */
const runs = (line: readonly Token[] | undefined): string[] =>
  (line ?? []).filter((t) => t.text.trim() !== "").map((t) => `${t.kind}:${t.text.trim()}`);

const find = (node: VNode, test: (n: VNode) => boolean): VNode[] => [
  ...(test(node) ? [node] : []),
  ...node.children.flatMap((c) => (typeof c === "string" ? [] : find(c, test))),
];

describe("code highlighter", () => {
  it("colours keywords, strings, numbers, comments and literals per language", () => {
    const python = highlight('x = "a#b"  # note\nreturn None', "python");
    expect(runs(python[0])).toEqual(["plain:x =", 'string:"a#b"', "comment:# note"]);
    expect(runs(python[1])).toEqual(["keyword:return", "number:None"]);
    expect(runs(highlight("select Id from t where n > 0x1F", "sql")[0])).toEqual([
      "keyword:select",
      "plain:Id",
      "keyword:from",
      "plain:t",
      "keyword:where",
      "plain:n >",
      "number:0x1F",
    ]);
    expect(runs(highlight('{"a": [1.5e3, true]}', "json")[0])).toEqual([
      "plain:{",
      'string:"a"',
      "plain:: [",
      "number:1.5e3",
      "plain:,",
      "number:true",
      "plain:]}",
    ]);
  });
});

describe("code highlighter across languages", () => {
  it("keeps a block comment's colour across lines and reads markup, styles and shell", () => {
    const c = highlight("int a; /* one\ntwo */ return a;", "c");
    expect(runs(c[1])).toEqual(["comment:two */", "keyword:return", "plain:a;"]);
    expect(runs(highlight('<a href="x">', "html")[0])).toEqual([
      "tag:<a",
      "plain:href=",
      'string:"x"',
      "plain:>",
    ]);
    expect(runs(highlight("@media x { color: #fff; }", "css")[0])).toEqual([
      "keyword:@media",
      "plain:x {",
      "tag:color",
      "plain::",
      "number:#fff",
      "plain:; }",
    ]);
    expect(runs(highlight('echo "$HOME" $1 # done', "bash")[0])).toEqual([
      "keyword:echo",
      'string:"$HOME"',
      "number:$1",
      "comment:# done",
    ]);
    expect(runs(highlight("if x then", "klingon")[0])).toEqual(["plain:if x then"]);
    expect(
      runs(
        highlight('%mm = transform.match ops{["linalg.matmul"]} in %root : (!t) -> i32', "mlir")[0],
      ),
    ).toEqual([
      "number:%mm",
      "plain:=",
      "keyword:transform.match",
      "plain:ops{[",
      'string:"linalg.matmul"',
      "plain:]} in",
      "number:%root",
      "plain:: (",
      "tag:!t",
      "plain:) ->",
      "tag:i32",
    ]);
  });

  it("gives back the exact text in one linear pass, even on unterminated input", () => {
    const hostile = `${'"\\'.repeat(1500)}\n${"/*".repeat(800)}\n${"'''".repeat(300)}`;
    for (const lang of CODE_LANGS) {
      const started = performance.now();
      const lines = highlight(hostile, lang);
      expect(performance.now() - started).toBeLessThan(200);
      expect(lines.map((l) => l.map((t) => t.text).join("")).join("\n")).toBe(hostile);
      const contiguous = lines.every((line) =>
        line.every(
          (t, i) =>
            t.col === (i === 0 ? 0 : (line[i - 1]?.col ?? 0) + (line[i - 1]?.text.length ?? 0)),
        ),
      );
      expect(contiguous).toBe(true);
    }
  });
});

describe("code primitive", () => {
  it("matches the golden", async () => {
    await expect(draw(code, [block], 0, { width: 480, height: 260 }).svg).toMatchFileSnapshot(
      "__golden__/code.svg",
    );
  });
});

describe("code primitive layout", () => {
  it("derives the line count and the first focused line, also from an expression", () => {
    const ctx = contextFor([block], 480, 260);
    expect(code.derive(block, ctx)).toEqual({ lines: 9, focused: 4 });
    const none = { ...block, focus: [] };
    expect(code.derive(none, contextFor([none], 480, 260))).toEqual({ lines: 9, focused: 0 });
    const computed = { ...block, focus: ["2 * 3", 99] };
    expect(code.derive(computed, contextFor([computed], 480, 260))["focused"]).toBe(6);
    expect(code.describe(block, { lines: 9, focused: 4 }, ctx)).toBe("python code of 9 lines");
  });

  it("lights the focus, fades the dimmed lines and outlines the selected span", () => {
    const { nodes } = draw(code, [block], 0, { width: 480, height: 260 });
    const root = nodes[0] as VNode;
    const lines = find(root, (n) => n.attrs["data-line"] !== undefined);
    expect(lines.map((n) => n.attrs["data-line"])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(
      lines.filter((n) => n.attrs["opacity"] === 0.35).map((n) => n.attrs["data-line"]),
    ).toEqual([7, 8]);
    expect(find(lines[3] as VNode, (n) => n.tag === "rect")).toHaveLength(2);
    const spans = find(root, (n) => n.attrs["data-span"] !== undefined);
    expect(spans.map((n) => [n.attrs["data-span"], n.attrs["fill-opacity"]])).toEqual([
      ["middle", 0.16],
      ["loop", 0],
    ]);
    expect(outOfBounds(root, 480, 260)).toEqual([]);
  });
});

describe("code primitive in a small canvas", () => {
  it("scrolls a short canvas to keep the focus in view and counts the hidden lines", () => {
    const late = { ...block, title: undefined, focus: [9], startLine: 120 };
    const { nodes } = draw(code, [late], 0, { width: 480, height: 90 });
    const root = nodes[0] as VNode;
    const shown = find(root, (n) => n.attrs["data-line"] !== undefined).map(
      (n) => n.attrs["data-line"],
    );
    expect(shown).toContain(128);
    expect(shown).not.toContain(120);
    expect(root.attrs["data-lines-cut"]).toBe(9 - shown.length);
  });

  it("cuts long lines with an ellipsis inside the canvas", () => {
    const long = {
      type: "code",
      id: "l",
      lang: "javascript",
      text: `const s = "${"x".repeat(300)}";`,
    };
    const { nodes, svg } = draw(code, [long], 0, { width: 240, height: 80 });
    expect(svg).toContain("…");
    expect(outOfBounds(nodes[0] as VNode, 240, 80)).toEqual([]);
  });

  it("boxes a printed line number or a span for callouts, and nothing scrolled away", () => {
    const ctx = contextFor([block], 480, 260);
    const none = { x: 0, y: 0, w: 0, h: 0 };
    const line = codeBoxOf(block, "4", ctx) ?? none;
    const span = codeBoxOf(block, "middle", ctx) ?? none;
    expect(line.w).toBeGreaterThan(400);
    expect(span.y).toBeCloseTo(line.y + 1);
    expect(span.w).toBeLessThan(line.w);
    expect(span.x + span.w).toBeCloseTo(line.x + line.w);
    expect(codeBoxOf(block, "40", ctx)).toBeUndefined();
    expect(codeBoxOf(block, "nothing", ctx)).toBeUndefined();
    expect(() => draw(code, [{ ...block, text: "" }], 0)).toThrow(/code.text/);
  });
});

describe("code span labels", () => {
  const pointed: Props = {
    type: "callouts",
    id: "c",
    items: [{ n: 1, target: "bs.middle", label: "x" }],
  };

  it("labels a span at the right of its row, clear of the code, and guides a pointed span to it", () => {
    const { nodes } = draw(code, [block, pointed], 0, { width: 480, height: 260 });
    const root = nodes[0] as VNode;
    const label = find(root, (n) => n.attrs["data-span-label"] !== undefined);
    expect(label.map((n) => [n.attrs["data-span-label"], n.children[0]])).toEqual([
      ["middle", "Midpoint"],
    ]);
    const guides = find(root, (n) => n.attrs["data-span-guide"] !== undefined);
    expect(guides.map((n) => n.attrs["data-span-guide"])).toEqual(["middle"]);
    expect(Number(guides[0]?.attrs["x2"])).toBeLessThan(Number(label[0]?.attrs["x"]));
    expect(outOfBounds(root, 480, 260)).toEqual([]);
  });

  it("shortens or drops a label the row has no room for and draws no guide without a callout", () => {
    const labels = (width: number): unknown[] =>
      find(draw(code, [block], 0, { width, height: 260 }).nodes[0] as VNode, (n) =>
        ["data-span-label", "data-span-guide"].some((k) => n.attrs[k] !== undefined),
      ).map((n) => n.children[0]);
    expect(labels(240)).toEqual(["Midpo…"]);
    expect(labels(200)).toEqual([]);
  });
});
