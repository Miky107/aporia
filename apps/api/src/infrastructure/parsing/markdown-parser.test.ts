import { describe, expect, it } from "vitest";
import { createMarkdownParser, parseMarkdown } from "./markdown-parser.js";

const encoder = new TextEncoder();

describe("parseMarkdown", () => {
  it("reads ATX headings with their levels and drops closing hashes", () => {
    expect(parseMarkdown("# Title\n\n### Deep heading ###\n")).toEqual([
      { kind: "heading", level: 1, text: "Title" },
      { kind: "heading", level: 3, text: "Deep heading" },
    ]);
  });

  it("treats a hash run without a following space as paragraph text", () => {
    expect(parseMarkdown("#NoSpace")).toEqual([{ kind: "paragraph", text: "#NoSpace" }]);
  });

  it("keeps the language of a fenced code block", () => {
    expect(parseMarkdown("```ts\nconst a = 1;\n```")).toEqual([
      { kind: "code", text: "```ts\nconst a = 1;\n```" },
    ]);
  });

  it("closes a tilde fence with a longer run and keeps its language", () => {
    expect(parseMarkdown("~~~py\nx = 1\n~~~~")).toEqual([
      { kind: "code", text: "```py\nx = 1\n```" },
    ]);
  });

  it("runs an unclosed fence to the end of the document", () => {
    expect(parseMarkdown("```\nline one\nline two")).toEqual([
      { kind: "code", text: "```\nline one\nline two\n```" },
    ]);
  });

  it("emits one list block per item and folds indented continuation lines into it", () => {
    expect(parseMarkdown("- first item\n  continued\n- second item\n1. third")).toEqual([
      { kind: "list", text: "first item continued" },
      { kind: "list", text: "second item" },
      { kind: "list", text: "third" },
    ]);
  });

  it("reads a pipe table as one table block, skipping the delimiter row", () => {
    expect(parseMarkdown("| Name | Score |\n| --- | --- |\n| Ada | 10 |\n| Linus | 9 |")).toEqual([
      { kind: "table", text: "Name | Score\nAda | 10\nLinus | 9" },
    ]);
  });

  it("keeps escaped pipes inside a cell", () => {
    expect(parseMarkdown("| a \\| b | c |\n|---|---|\n| 1 | 2 |")).toEqual([
      { kind: "table", text: "a | b | c\n1 | 2" },
    ]);
  });

  it("ends a table at the first row without a pipe and reads what follows as a paragraph", () => {
    expect(parseMarkdown("| x |\n|---|\n| y |\nno pipe here")).toEqual([
      { kind: "table", text: "x\ny" },
      { kind: "paragraph", text: "no pipe here" },
    ]);
  });

  it("joins the lines of a paragraph and separates paragraphs on blank lines", () => {
    expect(parseMarkdown("first line\nsecond line\n\nnext paragraph")).toEqual([
      { kind: "paragraph", text: "first line second line" },
      { kind: "paragraph", text: "next paragraph" },
    ]);
  });

  it("returns no blocks for a blank document", () => {
    expect(parseMarkdown("  \n\n")).toEqual([]);
  });
});

describe("createMarkdownParser", () => {
  it("parses bytes into a markdown document", async () => {
    const parsed = await createMarkdownParser().parse({
      bytes: encoder.encode("# Notes\n\nBody text."),
      mime: "text/markdown",
      filename: "notes.md",
    });
    expect(parsed).toEqual({
      kind: "markdown",
      parserVersion: "markdown-1",
      blocks: [
        { kind: "heading", level: 1, text: "Notes" },
        { kind: "paragraph", text: "Body text." },
      ],
    });
  });

  it("rejects a document with no text as empty-document", async () => {
    await expect(
      createMarkdownParser().parse({
        bytes: encoder.encode("# \n"),
        mime: "text/markdown",
        filename: undefined,
      }),
    ).rejects.toMatchObject({ code: "empty-document" });
  });
});
