import { describe, expect, it } from "vitest";
import { createHeadingOutliner, SUMMARY_MAX_CHARS } from "./outliner.js";

function run(headings: string[], excerpt = "") {
  return createHeadingOutliner().outline({ title: "Biology", kind: "markdown", headings, excerpt });
}

describe("createHeadingOutliner", () => {
  it("builds the heading tree from markdown-style depths", async () => {
    const result = await run(["# Biology", "## Cells", "### Membrane", "## Energy", "# Chemistry"]);
    expect(result.outline).toEqual([
      {
        title: "Biology",
        children: [
          { title: "Cells", children: [{ title: "Membrane", children: [] }] },
          { title: "Energy", children: [] },
        ],
      },
      { title: "Chemistry", children: [] },
    ]);
  });

  it("nests a heading under the nearest shallower one when levels are skipped", async () => {
    const result = await run(["# A", "### Deep", "## B"]);
    expect(result.outline).toEqual([
      {
        title: "A",
        children: [
          { title: "Deep", children: [] },
          { title: "B", children: [] },
        ],
      },
    ]);
  });

  it("treats an unmarked heading line as a top-level node and skips empty headings", async () => {
    const result = await run(["Introduction", "## Scope", "#", "# Next"]);
    expect(result.outline).toEqual([
      { title: "Introduction", children: [{ title: "Scope", children: [] }] },
      { title: "Next", children: [] },
    ]);
  });

  it("returns an empty outline when there are no headings", async () => {
    const result = await run([]);
    expect(result.outline).toEqual([]);
  });

  it("takes the first paragraph that is not a heading as the summary", async () => {
    const result = await run(
      [],
      "# Title\n\n## Intro\n\nFirst real paragraph.\n\nSecond paragraph.",
    );
    expect(result.summary).toBe("First real paragraph.");
  });

  it("caps the summary at SUMMARY_MAX_CHARS characters", async () => {
    const result = await run([], "a".repeat(1000));
    expect(SUMMARY_MAX_CHARS).toBe(800);
    expect(result.summary).toHaveLength(800);
  });

  it("returns a null summary when the excerpt holds only headings or whitespace", async () => {
    await expect(run([], "# Only heading")).resolves.toMatchObject({ summary: null });
    await expect(run([], "  \n\n  ")).resolves.toMatchObject({ summary: null });
  });
});
