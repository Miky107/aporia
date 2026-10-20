import { describe, expect, it } from "vitest";
import { draw } from "../text-structure.harness.js";
import { textFrame } from "./index.js";
import { columnsFor, layoutText } from "./layout.js";

const frame = { type: "text-frame", id: "tf", text: "The cat sleeps on the red rug", lang: "en" };

describe("text-frame layout", () => {
  it("wraps greedily and keeps offsets addressable", () => {
    const layout = layoutText("aa bb cc", 12 * 2 + 7.2 * 5);
    expect(layout.cols).toBe(5);
    expect(layout.tokens).toEqual([
      { start: 0, end: 2, line: 0, col: 0 },
      { start: 3, end: 5, line: 0, col: 3 },
      { start: 6, end: 8, line: 1, col: 0 },
    ]);
  });

  it("cuts words longer than a line and honours newlines", () => {
    const layout = layoutText("abcdefgh\nij", 24 + 7.2 * 3);
    expect(layout.tokens.map((t) => [t.start, t.end, t.line])).toEqual([[0, 3, 0], [3, 6, 1], [6, 8, 2], [9, 11, 3]]);
    expect(columnsFor(0)).toBe(1);
  });

  it("is deterministic", () => {
    expect(layoutText(frame.text, 200)).toEqual(layoutText(frame.text, 200));
  });
});

describe("text-frame render", () => {
  it("matches the golden", async () => {
    await expect(draw(textFrame, [frame], 0, { width: 200, height: 120 }).svg).toMatchFileSnapshot("__golden__/text-frame.svg");
  });

  it("describes from the catalog and derives nothing", () => {
    const { ctx } = draw(textFrame, [frame], 0);
    expect(textFrame.describe(frame, textFrame.derive(frame, ctx), ctx)).toBe(`Text of ${String(frame.text.length)} characters`);
    expect(textFrame.derive(frame, ctx)).toEqual({});
  });
});
