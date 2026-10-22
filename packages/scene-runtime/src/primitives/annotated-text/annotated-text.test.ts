import { describe, expect, it } from "vitest";
import { textFrame } from "../text-frame/index.js";
import { draw } from "../text-structure.harness.js";
import { tableFallback } from "./degrade.js";
import { annotatedText } from "./index.js";
import { spansOf } from "./spans.js";

const tf = {
  type: "text-frame",
  id: "tf",
  text: "The cat sleeps on the red rug and the dog watches",
  lang: "en",
};
const at = {
  type: "annotated-text",
  id: "at",
  on: "tf",
  spans: [
    { id: "s1", start: 0, end: 7, role: "subject" },
    { id: "s2", start: 8, end: 14, role: "verb" },
    { id: "s3", start: 34, end: 41, role: "subject" },
  ],
  hidden: ["s3"],
  links: [
    { from: "s1", to: "s2", label: "agrees" },
    { from: "s1", to: "s3" },
  ],
};
const props = [tf, at];

describe("annotated-text", () => {
  it("matches the golden", async () => {
    await expect(
      draw(annotatedText, props, 1, { width: 200, height: 120 }).svg,
    ).toMatchFileSnapshot("__golden__/annotated-text.svg");
  });

  it("tags each line once with its distinct roles, in the spans' tones", () => {
    const { svg } = draw(annotatedText, props, 1);
    expect(svg).toContain('data-key="tag:l0"');
    expect(svg).toMatch(
      /<tspan fill="var\(--scene-accent[^"]*">subject<\/tspan><tspan[^>]*> · <\/tspan><tspan fill="var\(--scene-tension[^"]*">verb<\/tspan>/,
    );
  });

  it("uses an authored tone and drops tags when roleTags is false or a callout names the span", () => {
    const toned = {
      ...at,
      spans: [{ id: "s1", start: 0, end: 7, role: "subject", tone: "muted" }],
    };
    expect(draw(annotatedText, [tf, toned], 1).svg).toContain('<tspan fill="var(--scene-muted');
    expect(draw(annotatedText, [tf, { ...at, roleTags: false }], 1).svg).not.toContain("tag:l");
    const callouts = {
      type: "callouts",
      id: "c",
      items: [
        { n: 1, target: "at.s1", label: "who" },
        { n: 2, target: "at.s2", label: "does" },
      ],
    };
    expect(draw(annotatedText, [tf, at, callouts], 1).svg).not.toContain("tag:l");
  });

  it("omits hidden spans and the links that touch them", () => {
    const { svg } = draw(annotatedText, props, 1);
    expect(svg).toContain('data-key="s1"');
    expect(svg).not.toContain('data-key="s3"');
    expect(svg).toContain('data-key="link:s1&gt;s2#0"');
    expect(svg).not.toContain("link:s1&gt;s3");
  });

  it("derives hiddenCount and the visible ids", () => {
    const { ctx } = draw(annotatedText, props, 1);
    expect(annotatedText.derive(at, ctx)).toEqual({ hiddenCount: 1, visible: ["s1", "s2"] });
  });

  it("describes with the catalog template", () => {
    const { ctx } = draw(annotatedText, props, 1);
    expect(annotatedText.describe(at, annotatedText.derive(at, ctx), ctx)).toBe(
      "Text with 3 marked spans, 1 hidden",
    );
  });

  it("fails when `on` names no text-frame", () => {
    expect(() => draw(annotatedText, [at], 0)).toThrow(/text-frame/);
  });
});

describe("annotated-text: fallback and anchors", () => {
  it("falls back to a table of visible spans and their links", () => {
    const { ctx } = draw(annotatedText, props, 1);
    const table = tableFallback(at, ctx);
    expect(table["rows"]).toEqual([
      { id: "s1", role: "subject", text: "The cat", link: "s2 (agrees)" },
      { id: "s2", role: "verb", text: "sleeps", link: "" },
    ]);
  });

  it("the text-frame keeps rendering alongside", () => {
    expect(draw(textFrame, props, 0).svg).toContain("cat");
  });
});

describe("annotated-text spans", () => {
  it("resolves quote anchors and clamps ranges", () => {
    const spans = spansOf(
      {
        spans: [
          { id: "q", anchor: { quote: "the", occurrence: 1 } },
          { id: "z", start: -5, end: 9999 },
          { id: "e", start: 4, end: 4 },
        ],
      },
      "ab the cd",
    );
    expect(spans.map((s) => [s.id, s.start, s.end])).toEqual([
      ["q", 3, 6],
      ["z", 0, 9],
    ]);
  });

  it("widens spans to whole words and drops whitespace-only ranges", () => {
    const spans = spansOf(
      {
        spans: [
          { id: "w", start: 6, end: 11 },
          { id: "ws", start: 3, end: 4 },
        ],
      },
      "The lion devours it",
    );
    expect(spans.map((s) => [s.id, s.start, s.end])).toEqual([["w", 4, 16]]);
  });
});
