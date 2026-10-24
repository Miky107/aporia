import { describe, expect, it } from "vitest";
import { applyPatch, h, patch, toSvgString } from "./index.js";

const tree = (r: number, extra = true) =>
  h("svg", { width: 10 }, [
    h("g", {}, [h("circle", { cx: 1, cy: 2, r })]),
    ...(extra ? [h("text", {}, ["hi"])] : []),
  ]);

describe("h", () => {
  it("rounds numbers, drops undefined attributes and rejects NaN", () => {
    expect(h("a", { x: 1.23456, y: undefined }).attrs).toEqual({ x: 1.23 });
    expect(() => h("a", { x: Number.NaN })).toThrow(/not a finite/);
  });
});

describe("toSvgString", () => {
  it("serializes attributes, escapes text and self-closes empty elements", () => {
    expect(toSvgString(h("text", { "aria-label": 'a"b' }, ["1 < 2 & 3"]))).toBe(
      '<text aria-label="a&quot;b">1 &lt; 2 &amp; 3</text>',
    );
    expect(toSvgString(h("line", { x1: 0 }))).toBe('<line x1="0"/>');
  });
});

describe("patch", () => {
  it("emits nothing for equal trees", () => {
    expect(patch(tree(3), tree(3))).toEqual([]);
  });

  it("changing one attribute is exactly one set op at the right path", () => {
    expect(patch(tree(3), tree(4))).toEqual([{ op: "set", path: [0, 0], name: "r", value: 4 }]);
  });

  it("emits unset, insert, remove and replace", () => {
    const prev = h("g", { a: 1, b: 2 }, [h("i"), h("i"), "t"]);
    const next = h("g", { a: 1 }, [h("b"), h("i"), "u", h("p")]);
    const ops = patch(prev, next);
    expect(ops.map((o) => o.op)).toEqual(["unset", "replace", "replace", "insert"]);
    expect(applyPatch(prev, ops)).toEqual(next);
  });

  it("removes trailing children from the end", () => {
    const prev = tree(3);
    const next = tree(3, false);
    const ops = patch(prev, next);
    expect(ops).toEqual([{ op: "remove", path: [], index: 1 }]);
    expect(applyPatch(prev, ops)).toEqual(next);
  });

  it("applyPatch reproduces the next tree", () => {
    const [a, b] = [tree(3), tree(9)];
    expect(applyPatch(a, patch(a, b))).toEqual(b);
  });

  it("refuses to replace the root with text", () => {
    expect(() => applyPatch(h("a"), [{ op: "replace", path: [], node: "x" }])).toThrow(/root/);
  });
});
