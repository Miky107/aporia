import { describe, expect, it } from "vitest";
import { draw } from "../text-structure.harness.js";
import { textFrame } from "./index.js";
import { advanceEm, widthOf } from "./advance.js";
import { layoutText, PAD, TEXT_SIZE } from "./layout.js";

const frame = { type: "text-frame", id: "tf", text: "The cat sleeps on the red rug", lang: "en" };

const px = (s: string): number => widthOf(s, 0, s.length, TEXT_SIZE);

describe("text-frame layout", () => {
  it("wraps greedily at the measured width and keeps offsets addressable", () => {
    const layout = layoutText("aa bb cc", 2 * PAD + px("aa bb") + 1);
    expect(layout.tokens.map((t) => [t.start, t.end, t.line])).toEqual([
      [0, 2, 0],
      [3, 5, 0],
      [6, 8, 1],
    ]);
    expect(layout.tokens[1]?.x).toBeCloseTo(PAD + px("aa "));
    expect(layout.tokens[2]?.x).toBe(PAD);
    expect(layout.rows.map((r) => [r.start, r.end])).toEqual([
      [0, 5],
      [6, 8],
    ]);
  });

  it("keeps the spaces inside a line and the indent after a hard break", () => {
    const layout = layoutText("a  b\n    c", 400);
    expect(layout.tokens[1]?.x).toBeCloseTo(PAD + px("a  "));
    expect(layout.tokens[2]?.x).toBeCloseTo(PAD + px("    "));
    expect(layout.rows[1]).toMatchObject({ line: 1, start: 9, x: layout.tokens[2]?.x });
  });

  it("cuts words longer than a line and honours newlines", () => {
    const layout = layoutText("abcdefgh\nij", 2 * PAD + px("abc") + 0.5);
    expect(layout.tokens.map((t) => [t.start, t.end, t.line])).toEqual([
      [0, 3, 0],
      [3, 6, 1],
      [6, 8, 2],
      [9, 11, 3],
    ]);
    expect(layoutText("abc", 0).tokens.every((t) => t.end > t.start)).toBe(true);
  });

  it("measures accented letters as their base and marks as nothing", () => {
    expect(advanceEm("é")).toBe(advanceEm("e"));
    expect(advanceEm("\u0301")).toBe(0);
  });

  it("is deterministic", () => {
    expect(layoutText(frame.text, 200)).toEqual(layoutText(frame.text, 200));
  });
});

describe("text-frame render", () => {
  it("matches the golden", async () => {
    await expect(draw(textFrame, [frame], 0, { width: 200, height: 120 }).svg).toMatchFileSnapshot(
      "__golden__/text-frame.svg",
    );
  });

  it("describes from the catalog and derives nothing", () => {
    const { ctx } = draw(textFrame, [frame], 0);
    expect(textFrame.describe(frame, textFrame.derive(frame, ctx), ctx)).toBe(
      `Text of ${String(frame.text.length)} characters`,
    );
    expect(textFrame.derive(frame, ctx)).toEqual({});
  });
});
