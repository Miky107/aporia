import { describe, expect, it } from "vitest";
import {
  collapseWhitespace,
  createTextParser,
  decodeUtf8Text,
  fencedCode,
  splitParagraphs,
  trimBlankLines,
} from "./text-parser.js";

const encoder = new TextEncoder();

function input(bytes: Uint8Array | string): {
  bytes: Uint8Array;
  mime: string;
  filename: string | undefined;
} {
  return {
    bytes: typeof bytes === "string" ? encoder.encode(bytes) : bytes,
    mime: "text/plain",
    filename: undefined,
  };
}

function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("decodeUtf8Text", () => {
  it("decodes UTF-8 and strips a byte order mark", () => {
    expect(decodeUtf8Text(encoder.encode("\uFEFFhola mundo"))).toBe("hola mundo");
  });

  it("rejects input that contains a NUL byte as not-text before decoding", () => {
    expect(thrownBy(() => decodeUtf8Text(new Uint8Array([0x68, 0x00, 0x69])))).toMatchObject({
      code: "not-text",
    });
  });

  it("rejects bytes that are not valid UTF-8 as not-utf8", () => {
    expect(thrownBy(() => decodeUtf8Text(new Uint8Array([0x68, 0xff, 0x69])))).toMatchObject({
      code: "not-utf8",
    });
  });
});

describe("splitParagraphs", () => {
  it("splits on blank lines and keeps line breaks inside a paragraph", () => {
    expect(splitParagraphs("one\ntwo\n\n\nthree")).toEqual(["one\ntwo", "three"]);
  });

  it("treats whitespace-only lines as blank and trims line ends", () => {
    expect(splitParagraphs("a  \r\n   \r\nb")).toEqual(["a", "b"]);
  });
});

describe("fencedCode, trimBlankLines and collapseWhitespace", () => {
  it("wraps a body in a fence that keeps the language", () => {
    expect(fencedCode("ts", "const a = 1;")).toBe("```ts\nconst a = 1;\n```");
  });

  it("lengthens the fence past any backtick run inside the body", () => {
    expect(fencedCode("", "```")).toBe("````\n```\n````");
  });

  it("returns an empty string for a blank body", () => {
    expect(fencedCode("ts", "  \n ")).toBe("");
  });

  it("drops leading and trailing blank lines but keeps indentation", () => {
    expect(trimBlankLines("\n\n  x\n  \n")).toBe("  x");
  });

  it("collapses every run of whitespace to one space", () => {
    expect(collapseWhitespace("  a \n\t b  ")).toBe("a b");
  });
});

describe("createTextParser", () => {
  it("emits one paragraph block per paragraph", async () => {
    const parsed = await createTextParser().parse(input("First.\n\nSecond."));
    expect(parsed).toEqual({
      kind: "text",
      parserVersion: "text-1",
      blocks: [
        { kind: "paragraph", text: "First." },
        { kind: "paragraph", text: "Second." },
      ],
    });
  });

  it("rejects binary garbage as not-text", async () => {
    const garbage = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0xff, 0xfe]);
    await expect(createTextParser().parse(input(garbage))).rejects.toMatchObject({
      code: "not-text",
    });
  });

  it("rejects non-UTF-8 input as not-utf8", async () => {
    await expect(
      createTextParser().parse(input(new Uint8Array([0x68, 0xff, 0x69]))),
    ).rejects.toMatchObject({
      code: "not-utf8",
    });
  });

  it("rejects whitespace-only input as empty-document", async () => {
    await expect(createTextParser().parse(input("  \n\n "))).rejects.toMatchObject({
      code: "empty-document",
    });
  });
});
