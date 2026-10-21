import { describe, expect, it } from "vitest";
import { createHtmlParser, decodeEntities, parseHtml } from "./html-parser.js";

const encoder = new TextEncoder();

function input(html: string): { bytes: Uint8Array; mime: string; filename: string | undefined } {
  return { bytes: encoder.encode(html), mime: "text/html", filename: undefined };
}

describe("parseHtml headings and blocks", () => {
  it("reads headings with their levels and decodes entities in their text", () => {
    expect(parseHtml("<h1>Title</h1><h3>Sub &amp; part</h3>")).toEqual([
      { kind: "heading", level: 1, text: "Title" },
      { kind: "heading", level: 3, text: "Sub & part" },
    ]);
  });

  it("emits paragraph, list item and table cell blocks", () => {
    const html =
      "<p>Hello <b>bold</b> world</p><ul><li>one</li><li>two</li></ul>" +
      "<table><tr><th>Name</th><td>Ada</td></tr></table>";
    expect(parseHtml(html)).toEqual([
      { kind: "paragraph", text: "Hello bold world" },
      { kind: "list", text: "one" },
      { kind: "list", text: "two" },
      { kind: "table", text: "Name" },
      { kind: "table", text: "Ada" },
    ]);
  });

  it("keeps loose text outside any element as a paragraph", () => {
    expect(parseHtml("Plain text")).toEqual([{ kind: "paragraph", text: "Plain text" }]);
  });

  it("treats br as a word break", () => {
    expect(parseHtml("<p>line one<br>line two</p>")).toEqual([
      { kind: "paragraph", text: "line one line two" },
    ]);
  });

  it("turns pre into a fenced code block and trims surrounding blank lines", () => {
    expect(parseHtml("<pre>\n  const a = 1;\n  return a;\n</pre>")).toEqual([
      { kind: "code", text: "```\n  const a = 1;\n  return a;\n```" },
    ]);
  });
});

describe("parseHtml raw-text elements", () => {
  it("drops script, style, noscript and template bodies, including a closing p inside a script", () => {
    const html =
      '<p>Visible</p><script>var x = "</p>secret";</script><style>p { color: red }</style>' +
      "<noscript>Enable JS</noscript><template><p>hidden</p></template><p>After</p>";
    expect(parseHtml(html)).toEqual([
      { kind: "paragraph", text: "Visible" },
      { kind: "paragraph", text: "After" },
    ]);
  });

  it("matches raw-text closing tags regardless of case", () => {
    expect(parseHtml('<SCRIPT>alert("</p>x")</SCRIPT><p>ok</p>')).toEqual([
      { kind: "paragraph", text: "ok" },
    ]);
  });

  it("skips an unclosed script to the end of input", () => {
    expect(parseHtml("<p>Ok</p><script>alert(1)")).toEqual([{ kind: "paragraph", text: "Ok" }]);
  });
});

describe("parseHtml markup handling", () => {
  it("drops comments and doctypes", () => {
    expect(parseHtml("<!DOCTYPE html><!-- hidden note --><p>Shown</p>")).toEqual([
      { kind: "paragraph", text: "Shown" },
    ]);
  });

  it("ends an unclosed comment at the end of input", () => {
    expect(parseHtml("<p>Before</p><!-- never closed")).toEqual([
      { kind: "paragraph", text: "Before" },
    ]);
  });

  it("reads a start tag whose quoted attribute contains a greater-than sign", () => {
    expect(parseHtml('<p title="a > b">Quoted</p>')).toEqual([
      { kind: "paragraph", text: "Quoted" },
    ]);
  });
});

describe("decodeEntities", () => {
  it("decodes named and numeric references in one pass", () => {
    expect(decodeEntities("&lt;b&gt; &quot;hi&quot; &#39;x&#39; &#65;&#x42; a&nbsp;b")).toBe(
      "<b> \"hi\" 'x' AB a b",
    );
  });

  it("does not decode an entity produced by another entity", () => {
    expect(decodeEntities("&amp;lt;")).toBe("&lt;");
  });

  it("keeps unknown named references as written", () => {
    expect(decodeEntities("&copy; &unknown;")).toBe("&copy; &unknown;");
  });

  it("replaces numeric references that name no character with U+FFFD", () => {
    const replacement = "\uFFFD";
    expect(decodeEntities("&#0;")).toBe(replacement);
    expect(decodeEntities("&#xD800;")).toBe(replacement);
    expect(decodeEntities("&#x110000;")).toBe(replacement);
  });
});

describe("createHtmlParser", () => {
  it("parses bytes into an html document", async () => {
    const parsed = await createHtmlParser().parse(input("<h2>Intro</h2><p>Text.</p>"));
    expect(parsed).toEqual({
      kind: "html",
      parserVersion: "html-1",
      blocks: [
        { kind: "heading", level: 2, text: "Intro" },
        { kind: "paragraph", text: "Text." },
      ],
    });
  });

  it("rejects a script-only page as empty-document", async () => {
    await expect(
      createHtmlParser().parse(input("<script>var x = 1;</script>")),
    ).rejects.toMatchObject({
      code: "empty-document",
    });
  });

  it("rejects bytes that are not valid UTF-8", async () => {
    const bytes = new Uint8Array([0x3c, 0x70, 0xff]);
    await expect(
      createHtmlParser().parse({ bytes, mime: "text/html", filename: undefined }),
    ).rejects.toMatchObject({
      code: "not-utf8",
    });
  });

  it("rejects input that contains a NUL byte as not-text", async () => {
    await expect(createHtmlParser().parse(input("<p>a\u0000b</p>"))).rejects.toMatchObject({
      code: "not-text",
    });
  });
});
