import { describe, expect, it } from "vitest";
import { createTextParser } from "../../infrastructure/parsing/text-parser.js";
import type { ParsedBlock, ParsedDocument } from "../../ports/document-parser.js";
import { CHUNK_MAX_CHARS, chunkDocument } from "./chunker.js";

const encoder = new TextEncoder();

function documentOf(blocks: ParsedBlock[]): ParsedDocument {
  return { kind: "text", parserVersion: "test-1", blocks };
}

function paragraph(text: string, page?: number): ParsedBlock {
  return page === undefined ? { kind: "paragraph", text } : { kind: "paragraph", text, page };
}

function heading(level: number, text: string): ParsedBlock {
  return { kind: "heading", level, text };
}

describe("chunkDocument sections", () => {
  it("returns no chunks for an empty document", () => {
    expect(chunkDocument(documentOf([]))).toEqual([]);
  });

  it("numbers chunks from zero in document order", () => {
    const chunks = chunkDocument(
      documentOf([
        paragraph("a"),
        heading(1, "Next"),
        paragraph("b"),
        heading(1, "Last"),
        paragraph("c"),
      ]),
    );
    expect(chunks.map((chunk) => chunk.ordinal)).toEqual([0, 1, 2]);
  });

  it("builds the section path and pops deeper or equal levels on each heading", () => {
    const chunks = chunkDocument(
      documentOf([
        heading(1, "Part"),
        heading(2, "Chapter"),
        paragraph("a"),
        heading(2, "Next"),
        paragraph("b"),
        heading(1, "Other"),
        paragraph("c"),
      ]),
    );
    expect(chunks).toEqual([
      { ordinal: 0, sectionPath: ["Part", "Chapter"], kind: "paragraph", page: null, content: "a" },
      { ordinal: 1, sectionPath: ["Part", "Next"], kind: "paragraph", page: null, content: "b" },
      { ordinal: 2, sectionPath: ["Other"], kind: "paragraph", page: null, content: "c" },
    ]);
  });
});

describe("chunkDocument packing and kinds", () => {
  it("does not pack prose across a heading", () => {
    const chunks = chunkDocument(documentOf([paragraph("x"), heading(1, "H"), paragraph("y")]));
    expect(chunks.map((chunk) => [chunk.sectionPath, chunk.content])).toEqual([
      [[], "x"],
      [["H"], "y"],
    ]);
  });

  it("does not pack prose across pages and reports the page of each chunk", () => {
    const chunks = chunkDocument(documentOf([paragraph("a", 1), paragraph("b", 2)]));
    expect(chunks.map((chunk) => [chunk.page, chunk.content])).toEqual([
      [1, "a"],
      [2, "b"],
    ]);
  });

  it("packs paragraphs up to the default budget", () => {
    const blocks = Array.from({ length: 5 }, () => paragraph("x".repeat(300)));
    const chunks = chunkDocument(documentOf(blocks));
    expect(chunks.map((chunk) => chunk.content.length)).toEqual([904, 602]);
  });

  it("drops whitespace-only blocks", () => {
    const chunks = chunkDocument(
      documentOf([paragraph("   "), paragraph("kept"), { kind: "code", text: "\n \n" }]),
    );
    expect(chunks.map((chunk) => chunk.content)).toEqual(["kept"]);
  });

  it("returns no chunks when the document holds only headings", () => {
    expect(chunkDocument(documentOf([heading(1, "A"), heading(2, "B")]))).toEqual([]);
  });

  it("keeps list and table blocks as their own kinds and packs only within a kind", () => {
    const chunks = chunkDocument(
      documentOf([
        { kind: "list", text: "one" },
        { kind: "list", text: "two" },
        { kind: "table", text: "a | b" },
      ]),
    );
    expect(chunks.map((chunk) => [chunk.kind, chunk.content])).toEqual([
      ["list", "one\n\ntwo"],
      ["table", "a | b"],
    ]);
  });
});

describe("chunkDocument oversize input", () => {
  it("splits an oversize paragraph at whitespace without breaking words", () => {
    const text = Array.from({ length: 400 }, (_, index) => `word${String(index)}`).join(" ");
    const chunks = chunkDocument(documentOf([paragraph(text)]));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.content.length <= CHUNK_MAX_CHARS)).toBe(true);
    expect(chunks.map((chunk) => chunk.content).join(" ")).toBe(text);
  });

  it("hard-cuts a word longer than the budget", () => {
    const chunks = chunkDocument(documentOf([paragraph("x".repeat(2500))]), { maxChars: 1000 });
    expect(chunks.map((chunk) => chunk.content.length)).toEqual([1000, 1000, 500]);
  });

  it("falls back to the default budget when maxChars is not finite", () => {
    const chunks = chunkDocument(documentOf([paragraph("x".repeat(1500))]), {
      maxChars: Number.NaN,
    });
    expect(chunks.map((chunk) => chunk.content.length)).toEqual([CHUNK_MAX_CHARS, 300]);
  });
});

describe("chunkDocument code blocks", () => {
  it("keeps a code block whole when it fits and records its section", () => {
    const code = "```ts\nconst a = 1;\n```";
    expect(chunkDocument(documentOf([heading(1, "Code"), { kind: "code", text: code }]))).toEqual([
      { ordinal: 0, sectionPath: ["Code"], kind: "code", page: null, content: code },
    ]);
  });

  it("splits a long code block on line boundaries", () => {
    const lines = Array.from(
      { length: 200 },
      (_, index) => `const value${String(index)} = ${String(index)};`,
    );
    const chunks = chunkDocument(documentOf([{ kind: "code", text: lines.join("\n") }]), {
      maxChars: 100,
    });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.kind === "code" && chunk.content.length <= 100)).toBe(
      true,
    );
    expect(chunks.flatMap((chunk) => chunk.content.split("\n"))).toEqual(lines);
  });

  it("does not pack prose into a code chunk", () => {
    const chunks = chunkDocument(
      documentOf([paragraph("intro"), { kind: "code", text: "```\nx\n```" }, paragraph("outro")]),
    );
    expect(chunks.map((chunk) => chunk.kind)).toEqual(["paragraph", "code", "paragraph"]);
  });
});

describe("chunkDocument at scale", () => {
  it("chunks a 10 MB single paragraph in bounded time without losing words", async () => {
    const text = "word ".repeat(2_000_000);
    const started = performance.now();
    const parsed = await createTextParser().parse({
      bytes: encoder.encode(text),
      mime: "text/plain",
      filename: undefined,
    });
    const chunks = chunkDocument(parsed);
    const elapsed = performance.now() - started;
    expect(chunks.length).toBeGreaterThan(5000);
    expect(chunks.every((chunk) => chunk.content.length <= CHUNK_MAX_CHARS)).toBe(true);
    expect(chunks.map((chunk) => chunk.content).join(" ")).toBe(text.trimEnd());
    expect(elapsed).toBeLessThan(10_000);
  }, 30_000);

  it("chunks a 10 MB multi-paragraph text in bounded time", async () => {
    const text = "The quick brown fox jumps over the lazy dog.\n\n".repeat(217_400);
    const started = performance.now();
    const parsed = await createTextParser().parse({
      bytes: encoder.encode(text),
      mime: "text/plain",
      filename: undefined,
    });
    const chunks = chunkDocument(parsed);
    const elapsed = performance.now() - started;
    expect(chunks.length).toBeGreaterThan(1000);
    expect(chunks.every((chunk) => chunk.content.length <= CHUNK_MAX_CHARS)).toBe(true);
    expect(elapsed).toBeLessThan(10_000);
  }, 30_000);
});
