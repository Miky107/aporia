import { describe, expect, it } from "vitest";
import type { ParsedBlock } from "../../ports/document-parser.js";
import { createCodeParser, parseCode } from "./code-parser.js";

const encoder = new TextEncoder();

function headingsOf(blocks: readonly ParsedBlock[]): string[] {
  return blocks.filter((block) => block.kind === "heading").map((block) => block.text);
}

function numberedLines(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `line ${String(index + 1)}`);
}

describe("parseCode with declarations", () => {
  it("keeps preamble code first, then one heading and code block per declaration", () => {
    const source = [
      'import { x } from "./x";',
      "const LIMIT = 3;",
      "",
      "export function alpha(n: number): number {",
      "  return n + LIMIT;",
      "}",
      "",
      "class Beta {",
      "  run() {}",
      "}",
    ].join("\n");
    expect(parseCode(source, "module.ts")).toEqual([
      { kind: "code", text: '```typescript\nimport { x } from "./x";\nconst LIMIT = 3;\n```' },
      { kind: "heading", level: 1, text: "alpha" },
      {
        kind: "code",
        text: "```typescript\nexport function alpha(n: number): number {\n  return n + LIMIT;\n}\n```",
      },
      { kind: "heading", level: 1, text: "Beta" },
      { kind: "code", text: "```typescript\nclass Beta {\n  run() {}\n}\n```" },
    ]);
  });

  it("finds Python definitions and classes", () => {
    const source =
      "import os\n\ndef load(path):\n    return open(path)\n\nclass Store:\n    pass\n";
    expect(parseCode(source, "store.py")).toEqual([
      { kind: "code", text: "```python\nimport os\n```" },
      { kind: "heading", level: 1, text: "load" },
      { kind: "code", text: "```python\ndef load(path):\n    return open(path)\n```" },
      { kind: "heading", level: 1, text: "Store" },
      { kind: "code", text: "```python\nclass Store:\n    pass\n```" },
    ]);
  });

  it("normalizes CRLF line endings", () => {
    expect(parseCode("def a():\r\n  pass\r\n", "a.py")).toEqual([
      { kind: "heading", level: 1, text: "a" },
      { kind: "code", text: "```python\ndef a():\n  pass\n```" },
    ]);
  });

  it("reads the extension case-insensitively", () => {
    expect(headingsOf(parseCode("def run():\n    pass\n", "MAIN.PY"))).toEqual(["run"]);
  });
});

describe("parseCode declaration names by language", () => {
  const cases: ReadonlyArray<readonly [string, string, readonly string[]]> = [
    [
      "main.go",
      "package main\n\nfunc (s *Store) Load() error {\n\treturn nil\n}\n\nfunc main() {}\n",
      ["Load", "main"],
    ],
    ["app.rb", "module Shop\n  class Cart\n  end\nend\n\ndef total\n  0\nend\n", ["Shop", "total"]],
    [
      "schema.sql",
      "CREATE TABLE IF NOT EXISTS users (id int);\n\ncreate or replace view active_users as select 1;\n",
      ["users", "active_users"],
    ],
    [
      "deploy.sh",
      "#!/bin/sh\nset -e\n\nbuild() {\n  make\n}\n\nfunction release() {\n  echo ok\n}\n",
      ["build", "release"],
    ],
    [
      "Cart.java",
      "package shop;\n\npublic final class Cart {\n  int total() { return 0; }\n}\n\ninterface Priced {}\n",
      ["Cart", "Priced"],
    ],
    ["Cart.cs", "namespace Shop\n{\n}\n\npublic sealed class Cart\n{\n}\n", ["Shop", "Cart"]],
    ["point.h", "struct Point {\n  int x;\n};\n", ["Point"]],
  ];
  for (const [filename, source, names] of cases) {
    it(`finds the declarations of ${filename}`, () => {
      expect(headingsOf(parseCode(source, filename))).toEqual(names);
    });
  }
});

describe("parseCode fallback windows", () => {
  it("splits an unknown extension into 80-line windows without a language label", () => {
    const lines = numberedLines(170);
    const blocks = parseCode(lines.join("\n"), "data.xyz");
    expect(blocks).toEqual([
      { kind: "code", text: `\`\`\`\n${lines.slice(0, 80).join("\n")}\n\`\`\`` },
      { kind: "code", text: `\`\`\`\n${lines.slice(80, 160).join("\n")}\n\`\`\`` },
      { kind: "code", text: `\`\`\`\n${lines.slice(160).join("\n")}\n\`\`\`` },
    ]);
  });

  it("labels fallback windows with the language when the file has no declarations", () => {
    expect(parseCode("const a = 1;\nconst b = 2;\n", "app.js")).toEqual([
      { kind: "code", text: "```javascript\nconst a = 1;\nconst b = 2;\n```" },
    ]);
  });

  it("uses an unlabelled window when no file name is given", () => {
    expect(parseCode("x = 1", undefined)).toEqual([{ kind: "code", text: "```\nx = 1\n```" }]);
  });
});

describe("createCodeParser", () => {
  it("parses bytes into a code document", async () => {
    const parsed = await createCodeParser().parse({
      bytes: encoder.encode("def run():\n    pass"),
      mime: "text/x-python",
      filename: "main.py",
    });
    expect(parsed).toEqual({
      kind: "code",
      parserVersion: "code-1",
      blocks: [
        { kind: "heading", level: 1, text: "run" },
        { kind: "code", text: "```python\ndef run():\n    pass\n```" },
      ],
    });
  });

  it("rejects blank source as empty-document", async () => {
    await expect(
      createCodeParser().parse({
        bytes: encoder.encode("  \n\n"),
        mime: "text/plain",
        filename: "a.ts",
      }),
    ).rejects.toMatchObject({ code: "empty-document" });
  });

  it("rejects NUL bytes as not-text", async () => {
    await expect(
      createCodeParser().parse({
        bytes: new Uint8Array([0x61, 0x00]),
        mime: "text/plain",
        filename: "a.ts",
      }),
    ).rejects.toMatchObject({ code: "not-text" });
  });
});
